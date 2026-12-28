import type { ORIGINS } from "../../stats/actions";
import { FUNNEL } from "../../stats/funnel";
import type { ActionRow, KnownCutter } from "./data";
import { cutterKey } from "./filters";
import { fmt } from "./parts";

/** What opens a cutter – a link, a short link, the jar. */
const OPENED = new Set(["cutter-opened"]);

const ORIGIN_LABEL: Record<(typeof ORIGINS)[number], string> = {
  link: "link",
  "short-link": "short link",
  jar: "jar",
  template: "template",
  import: "import",
  drawn: "drawn",
};

/** A cutter and the visits that did something with it. */
export type CutterRow = {
  key: string;
  opened: Set<string>;
  downloaded: Set<string>;
  kept: Set<string>;
  shared: Set<string>;
  origins: Map<string, number>;
};

const emptyRow = (key: string): CutterRow => ({
  key,
  opened: new Set(),
  downloaded: new Set(),
  kept: new Set(),
  shared: new Set(),
  origins: new Map(),
});

/**
 * Every cutter of these actions, by the fingerprint of its shape – each
 * counting visits, not clicks: opened (by a link, a short link, the jar),
 * downloaded, kept, shared.
 */
export const cutterRows = (
  actions: readonly ActionRow[],
  shortCodes: ReadonlyMap<string, string>
) => {
  const rows = new Map<string, CutterRow>();
  for (const action of actions) {
    const key = cutterKey(action, shortCodes);
    if (!key) continue;
    const row = rows.get(key) ?? emptyRow(key);
    rows.set(key, row);
    // Without a visit (never, since the id came with the fingerprint) the
    // row itself counts.
    const who = action.visit ?? String(action.id ?? action.createdAt);
    if (OPENED.has(action.name)) {
      row.opened.add(who);
      if (action.origin) {
        row.origins.set(
          action.origin,
          (row.origins.get(action.origin) ?? 0) + 1
        );
      }
    }
    if (FUNNEL.downloaded.has(action.name)) row.downloaded.add(who);
    if (FUNNEL.kept.has(action.name)) row.kept.add(who);
    if (FUNNEL.shared.has(action.name)) row.shared.add(who);
  }
  return rows;
};

/** The visits that did anything with it. */
export const visitsOf = (row: CutterRow) =>
  new Set([...row.opened, ...row.downloaded, ...row.kept, ...row.shared]);

export const rate = (row: CutterRow) =>
  row.opened.size
    ? `${Math.round((row.downloaded.size / row.opened.size) * 100)}%`
    : "–";

/** How it was opened, by how many – most first. */
export const originsOf = (row: CutterRow) =>
  [...row.origins.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(
      ([origin]) => ORIGIN_LABEL[origin as keyof typeof ORIGIN_LABEL] ?? origin
    );

/** “Own drawing · opened via link · kept 3× · shared 1×”. */
export const aboutOf = (row: CutterRow, known: KnownCutter | undefined) =>
  [
    known?.kind ?? "Own drawing",
    originsOf(row).length ? `opened via ${originsOf(row).join(", ")}` : null,
    row.kept.size ? `kept ${fmt(row.kept.size)}×` : null,
    row.shared.size ? `shared ${fmt(row.shared.size)}×` : null,
  ]
    .filter(Boolean)
    .join(" · ");
