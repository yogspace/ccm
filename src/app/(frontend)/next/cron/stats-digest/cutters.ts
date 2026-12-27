import { readFile } from "node:fs/promises";
import path from "node:path";
import type { BasePayload } from "payload";
import sharp from "sharp";
import { modelOf } from "@/account/rules";
import { cutterKey } from "@/fields/analytics/filters";
import { MEDIA_DIR } from "@/media";
import { actionLabel } from "@/stats/actions";
import { shapeFingerprint } from "@/stats/fingerprint";
import { FUNNEL } from "@/stats/funnel";
import { CUTTER_PICTURE, type ReportCutter } from "./email";

/**
 * The cutters in the mail report – as the admin's Cutters section counts
 * them: by the fingerprint of their shape (stats/fingerprint.ts), each
 * counting visits, not clicks – opened (by a link, a short link, the jar),
 * downloaded, kept, shared. Online cookies and gallery cards by their name and
 * picture, someone's own drawing as “Zeichnung #a3f2”; those seen in one
 * visit only counted, not listed. Templates apart: which were inserted.
 */

/** An action as stored – the fields read here. */
export type CutterAction = {
  id?: string | number;
  name: string;
  visit?: string | null;
  shape?: string | null;
  origin?: string | null;
  ref?: string | null;
  createdAt?: string | null;
};

type Upload = {
  filename?: string | null;
  sizes?: Record<string, { filename?: string | null } | undefined> | null;
} | null;

type Known = {
  name: string;
  kind: string;
  /** Its picture on disk – the short link's preview, the card's picture. */
  file: string | null;
};

/** Cutters listed in the mail – the rest is in the admin. */
const TOP_CUTTERS = 6;

/** The smallest size of an upload there is, else the upload itself. */
const fileOf = (dir: string, upload: Upload | string | undefined) => {
  if (!upload || typeof upload === "string") return null;
  const name =
    upload.sizes?.thumbnail?.filename ??
    upload.sizes?.card?.filename ??
    upload.filename;
  return name ? path.join(MEDIA_DIR, dir, name) : null;
};

/**
 * The cutters the report can name: online cookies and gallery cards by their
 * shape's fingerprint (a short link also by its code), templates by id.
 */
const knownCutters = async (payload: BasePayload) => {
  const find = <T>(collection: string, select: Record<string, true>) =>
    payload
      .find({
        // biome-ignore lint/suspicious/noExplicitAny: three collections, one call
        collection: collection as any,
        depth: 1,
        locale: "de",
        pagination: false,
        select,
        overrideAccess: true,
      })
      .then(({ docs }) => docs as unknown as T[])
      .catch((error) => {
        console.error(`[stats-digest] ${collection} not read:`, error);
        return [] as T[];
      });
  const [shortLinks, gallery, templates] = await Promise.all([
    find<{
      code?: string | null;
      shape?: string | null;
      name?: string | null;
      preview?: Upload | string;
    }>("online-cookies", {
      code: true,
      shape: true,
      name: true,
      preview: true,
    }),
    find<{
      name?: string | null;
      link?: string | null;
      picture?: Upload | string;
    }>("gallery", { name: true, link: true, picture: true }),
    find<{ id: string | number; name?: string | null }>("templates", {
      name: true,
    }),
  ]);
  const cutters = new Map<string, Known>();
  const shortCodes = new Map<string, string>();
  for (const link of shortLinks) {
    if (!(link.code && link.shape)) continue;
    const key = await shapeFingerprint(link.shape);
    shortCodes.set(link.code, key);
    cutters.set(key, {
      name: link.name || link.code,
      kind: "Online-Keks",
      file: fileOf("short-link-previews", link.preview),
    });
  }
  // Gallery cards last: their names win – they are the ones people know.
  for (const card of gallery) {
    const model = card.link
      ? modelOf(new URL(card.link, "https://x").hash)
      : null;
    if (!model) continue;
    cutters.set(await shapeFingerprint(model), {
      name: card.name || "Ausstecher",
      kind: "Galeriekarte",
      file: fileOf("media", card.picture),
    });
  }
  const templateNames = new Map(
    templates.map((t) => [String(t.id), t.name || "Vorlage"])
  );
  return { cutters, shortCodes, templateNames };
};

/** A picture for the mail: small, on the card's cream, as PNG (not WebP). */
const pictureOf = async (file: string) => {
  const size = CUTTER_PICTURE * 2;
  return sharp(await readFile(file))
    .resize(size, size, {
      fit: "contain",
      background: { r: 253, g: 248, b: 239, alpha: 1 },
    })
    .flatten({ background: { r: 253, g: 248, b: 239 } })
    .png({ compressionLevel: 9, palette: true })
    .toBuffer();
};

/** “Zeichnung #a3f2”, “Online-Keks Ab3dE7x” – a cutter the report cannot name. */
const unnamed = (key: string) =>
  key.startsWith("short:")
    ? `Online-Keks ${key.slice(6)}`
    : `Zeichnung #${key.slice(0, 4)}`;

/** A visit's actions as a short trail: “◇ Herz · ✎ gemalt · ⬇ 3MF”. */
const trailOf = (
  actions: CutterAction[],
  nameOf: (action: CutterAction) => string | null,
  templateNames: ReadonlyMap<string, string>
) => {
  const parts: string[] = [];
  for (const action of actions) {
    const part = (() => {
      switch (action.name) {
        case "cutter-opened":
          return `◇ ${nameOf(action) ?? "Ausstecher"}`;
        case "template":
          return `◇ Vorlage ${(action.ref && templateNames.get(action.ref)) || ""}`.trim();
        case "svg-import":
          return "◇ SVG";
        case "drawing-started":
          return "✎ gemalt";
        case "cookie-saved":
          return "★ gespeichert";
        case "download-3mf":
        case "card-download-3mf":
          return "⬇ 3MF";
        case "download-stl":
        case "card-download-stl":
          return "⬇ STL";
        case "card-created":
          return "✉ Karte";
        case "share-link":
          return "↗ Link";
        case "share-image":
          return "↗ Bild";
        case "save-image":
          return "▣ Bild";
        default:
          return actionLabel(action.name, "de");
      }
    })();
    if (parts.at(-1) !== part) parts.push(part);
  }
  return parts.length > 8
    ? `${parts.slice(0, 8).join(" · ")} · …`
    : parts.join(" · ");
};

/**
 * The period's cutters and templates, with the pictures to embed – and the
 * trail of each visit, for the latest visitors.
 */
export const reportCutters = async (
  payload: BasePayload,
  actions: CutterAction[]
) => {
  const relevant = actions.some(
    (a) => a.shape || a.ref || a.origin || a.name === "template"
  );
  const { cutters, shortCodes, templateNames } = relevant
    ? await knownCutters(payload)
    : {
        cutters: new Map<string, Known>(),
        shortCodes: new Map<string, string>(),
        templateNames: new Map<string, string>(),
      };

  type Row = {
    key: string;
    opened: Set<string>;
    downloaded: Set<string>;
    kept: Set<string>;
    shared: Set<string>;
  };
  const rows = new Map<string, Row>();
  const templates = new Map<string, Set<string>>();
  for (const action of actions) {
    // Without a visit (from before the id was sent) the row itself counts.
    const who = action.visit ?? String(action.id ?? action.createdAt);
    if (action.name === "template" && action.ref) {
      const visits = templates.get(action.ref) ?? new Set<string>();
      visits.add(who);
      templates.set(action.ref, visits);
    }
    const key = cutterKey(action, shortCodes);
    if (!key) continue;
    const row = rows.get(key) ?? {
      key,
      opened: new Set<string>(),
      downloaded: new Set<string>(),
      kept: new Set<string>(),
      shared: new Set<string>(),
    };
    if (action.name === "cutter-opened") row.opened.add(who);
    if (FUNNEL.downloaded.has(action.name)) row.downloaded.add(who);
    if (FUNNEL.kept.has(action.name)) row.kept.add(who);
    if (FUNNEL.shared.has(action.name)) row.shared.add(who);
    rows.set(key, row);
  }
  const reach = (row: Row) =>
    new Set([...row.opened, ...row.downloaded, ...row.kept, ...row.shared])
      .size;
  const all = [...rows.values()].sort(
    (a, b) => reach(b) - reach(a) || b.downloaded.size - a.downloaded.size
  );
  // Someone's own drawing seen in one visit only: counted, not listed.
  const listed = all.filter((row) => cutters.has(row.key) || reach(row) > 1);
  const shown = listed.slice(0, TOP_CUTTERS);

  // Each picture on its own – one missing (locally, without the media
  // synced) leaves the others.
  const pictures = await Promise.all(
    shown.map(async (row) => {
      const file = cutters.get(row.key)?.file;
      if (!file) return null;
      try {
        return await pictureOf(file);
      } catch {
        return null;
      }
    })
  );
  const files = shown.flatMap((_, i) => {
    const content = pictures[i];
    return content
      ? [
          {
            filename: `ausstecher-${i + 1}.png`,
            contentId: `cutter-${i}`,
            content,
          },
        ]
      : [];
  });

  const nameOf = (action: CutterAction) => {
    const key = cutterKey(action, shortCodes);
    return key ? (cutters.get(key)?.name ?? unnamed(key)) : null;
  };

  return {
    top: shown.map(
      (row, i): ReportCutter => ({
        name: cutters.get(row.key)?.name ?? unnamed(row.key),
        kind: cutters.get(row.key)?.kind ?? "Eigene Zeichnung",
        opened: row.opened.size,
        downloaded: row.downloaded.size,
        kept: row.kept.size,
        shared: row.shared.size,
        image: pictures[i] ? `cid:cutter-${i}` : undefined,
      })
    ),
    /** Listed, but not in the mail. */
    more: listed.length - shown.length,
    /** Someone's own drawings seen in one visit only. */
    once: all.length - listed.length,
    /** Which templates were inserted, by how many visits. */
    templates: [...templates.entries()]
      .map(([id, visits]): [string, number] => [
        templateNames.get(id) ?? "Vorlage (gelöscht)",
        visits.size,
      ])
      .sort((a, b) => b[1] - a[1]),
    files,
    /** A visit's actions as a trail, by its id. */
    trail: (list: CutterAction[]) => trailOf(list, nameOf, templateNames),
  };
};
