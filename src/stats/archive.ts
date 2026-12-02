import type { BasePayload } from "payload";
import { RETENTION_DAYS, SITE_NAME, TIME_ZONE } from "./config";
import { sourceGroup } from "./device-class";
import { sendMail } from "./send-mail";

/**
 * The page views kept beyond the 90 days: every RETENTION_DAYS days a CSV
 * of the views since the last file (collections/stats-archives.ts). Called
 * by the daily cron before it prunes – so the views of the last file's end
 * are still there; a run missed is made up the next day, the file then
 * reaching back to the last one's end.
 *
 * Anonymous: no visit id, no view id, no account – and the time to the hour
 * only, so no visit can be pieced together again. What stays is what the
 * counts need: the hour, page, source, device, system, browser, country,
 * language and the step within its visit (1: where it began).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const COLUMNS = [
  "hour",
  "path",
  "source",
  "device",
  "os",
  "browser",
  "country",
  "language",
  "step",
] as const;

type ArchivedView = {
  createdAt: string;
  path?: string | null;
  referrer?: string | null;
  device?: string | null;
  os?: string | null;
  browser?: string | null;
  country?: string | null;
  language?: string | null;
  step?: number | null;
};

/** “2026-12-02 10:00” – the hour of a view, in Berlin time. */
const hourFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});
const hourOf = (iso: string) => `${hourFormat.format(new Date(iso))}:00`;

/** “2026-12-02” – a day for the file's name, in Berlin time. */
const dayOf = (t: number) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE }).format(t);

/**
 * A CSV field: quoted where it has to be – and never read as a formula by a
 * spreadsheet (a path or source starting with = + - @).
 */
const field = (value: string | number | null | undefined) => {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The byte order mark – Excel reads UTF-8 only with it. */
export const BOM = String.fromCharCode(0xfeff);

/** The views as CSV – UTF-8 with a BOM, so Excel reads it as such. */
export const pageViewsCsv = (views: ArchivedView[]) =>
  `${BOM}${[
    COLUMNS.join(","),
    ...views.map((view) =>
      [
        hourOf(view.createdAt),
        view.path,
        sourceGroup(view.referrer),
        view.device,
        view.os,
        view.browser,
        view.country,
        view.language,
        view.step,
      ]
        .map(field)
        .join(",")
    ),
  ].join("\r\n")}\r\n`;

/**
 * Writes the next file when its time has come – RETENTION_DAYS after the
 * last one ended, the first one at once. Nothing when no views came since.
 */
export const archiveIfDue = async (
  payload: BasePayload,
  now: number
): Promise<{ file: string; rows: number; mailed: boolean } | null> => {
  const {
    docs: [last],
  } = await payload.find({
    collection: "stats-archives",
    sort: "-to",
    limit: 1,
    depth: 0,
    select: { to: true },
    overrideAccess: true,
  });
  const lastTo = last?.to ? new Date(last.to).getTime() : null;
  if (lastTo !== null && now - lastTo < RETENTION_DAYS * DAY_MS) return null;

  const until = new Date(now).toISOString();
  const { docs } = await payload.find({
    collection: "page-views",
    where: {
      and: [
        { createdAt: { less_than: until } },
        ...(lastTo !== null
          ? [
              {
                createdAt: {
                  greater_than_equal: new Date(lastTo).toISOString(),
                },
              },
            ]
          : []),
      ],
    },
    sort: "createdAt",
    depth: 0,
    pagination: false,
    select: {
      createdAt: true,
      path: true,
      referrer: true,
      device: true,
      os: true,
      browser: true,
      country: true,
      language: true,
      step: true,
    },
    overrideAccess: true,
  });
  const views = docs as unknown as ArchivedView[];
  if (!views.length) return null;

  const from = lastTo ?? new Date(views[0].createdAt).getTime();
  const name = `page-views_${dayOf(from)}_${dayOf(now)}.csv`;
  const data = Buffer.from(pageViewsCsv(views), "utf8");
  const archive = await payload.create({
    collection: "stats-archives",
    data: {
      from: new Date(from).toISOString(),
      to: until,
      rows: views.length,
    },
    file: { data, mimetype: "text/csv", name, size: data.length },
    overrideAccess: true,
  });
  const mailed = await mailArchive({
    name,
    data,
    rows: views.length,
    period: `${dateOf(from)} – ${dateOf(now)}`,
    adminPath: `/admin/collections/stats-archives/${archive.id}`,
  });
  return { file: name, rows: views.length, mailed };
};

/** “7.10.2026” – a day in the mail, in Berlin time. */
const dateOf = (t: number) =>
  new Date(t).toLocaleDateString("de-DE", { timeZone: TIME_ZONE });

/** Above this the file stays in the admin only – Resend takes 40 MB a mail. */
const MAX_ATTACHMENT = 25 * 1024 * 1024;

/**
 * The new file by mail to whoever gets the report (MAIL_STATS_RECIPIENT) –
 * attached, so it can be kept anywhere. Without mail configured, or should
 * sending fail, the file is still in the admin: only logged.
 */
const mailArchive = async ({
  name,
  data,
  rows,
  period,
  adminPath,
}: {
  name: string;
  data: Buffer;
  rows: number;
  period: string;
  adminPath: string;
}) => {
  const to = process.env.MAIL_STATS_RECIPIENT;
  if (!to) return false;
  const server = process.env.NEXT_PUBLIC_SERVER_URL ?? "https://ccm.mxwr.de";
  const attached = data.length <= MAX_ATTACHMENT;
  const count = rows.toLocaleString("de-DE");
  const result = await sendMail({
    to,
    subject: `${SITE_NAME} · Statistik-Archiv: ${count} Seitenaufrufe (${period})`,
    text: [
      `${attached ? "Im Anhang" : "Im Admin"} die Seitenaufrufe vom ${period.replace(" – ", " bis ")} als CSV (${name}, ${count} Zeilen) – anonym: ohne Besuch, ohne Konto, auf die Stunde gerundet.`,
      "",
      "Spalten: hour (Berliner Zeit), path, source, device, os, browser, country, language, step (1 = Einstieg).",
      "",
      `Die Datei liegt auch im Admin unter Settings → Statistics archive: ${server}${adminPath}`,
      "Die nächste kommt in 90 Tagen.",
    ].join("\n"),
    ...(attached && { attachments: [{ filename: name, content: data }] }),
  });
  if (!result.ok) {
    console.error("[stats-archive] mail not sent:", result.error);
  }
  return result.ok;
};
