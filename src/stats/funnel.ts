/**
 * From visit to cutter – which actions make a visit reach each step: worked
 * on a cutter (opened one, drew, inserted a template, imported an SVG), kept
 * it (saved in the jar or downloaded), downloaded, shared. For the admin
 * (Overview, Cutters, account profiles) and the mail report alike – no React
 * here, so the server can import it.
 */
export const FUNNEL = {
  worked: new Set([
    "cutter-opened",
    "drawing-started",
    "template",
    "svg-import",
  ]),
  kept: new Set([
    "cookie-saved",
    "download-3mf",
    "download-stl",
    "card-download-3mf",
    "card-download-stl",
  ]),
  downloaded: new Set([
    "download-3mf",
    "download-stl",
    "card-download-3mf",
    "card-download-stl",
  ]),
  shared: new Set(["share-link", "share-image", "save-image", "card-created"]),
};

export type FunnelCounts = {
  visited: number;
  worked: number;
  kept: number;
  downloaded: number;
  shared: number;
};

/**
 * How many of the visits reached each step – by their actions, joined by the
 * visit id (actions without one, from before it was sent, count for none).
 */
export const funnelOf = (
  visits: ReadonlySet<string>,
  actions: readonly { name: string; visit?: string | null }[]
): FunnelCounts => {
  const reached = new Map<string, Set<string>>();
  for (const action of actions) {
    if (!(action.visit && visits.has(action.visit))) continue;
    const names = reached.get(action.visit) ?? new Set<string>();
    names.add(action.name);
    reached.set(action.visit, names);
  }
  const reach = (step: ReadonlySet<string>) =>
    [...reached.values()].filter((names) =>
      [...names].some((name) => step.has(name))
    ).length;
  return {
    visited: visits.size,
    worked: reach(FUNNEL.worked),
    kept: reach(FUNNEL.kept),
    downloaded: reach(FUNNEL.downloaded),
    shared: reach(FUNNEL.shared),
  };
};
