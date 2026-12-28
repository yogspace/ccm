import { TRACKING } from "../../stats/config";
import { browserName, deviceProfile, osFamily } from "../../stats/visit-matrix";

/**
 * Narrowing the analytics down: every row the admin clicks (a source, a
 * device profile, a country, an account, a cutter …) becomes a filter, and
 * every section then counts only the visits that match all filters – with
 * their page views and their actions. A visit is what its page views share
 * (the random visit id, analytics.ts); its actions join it by that id.
 */

export type FilterKey =
  | "deviceClass"
  | "os"
  | "browser"
  | "profile"
  | "source"
  | "country"
  | "language"
  | "login"
  | "account"
  | "cutter";

export type Filters = Partial<Record<FilterKey, string>>;

export const FILTER_LABELS: Record<FilterKey, string> = {
  deviceClass: "Device",
  os: "System",
  browser: "Browser",
  profile: "Device profile",
  source: "Source",
  country: "Country",
  language: "Language",
  login: "Login",
  account: "Account",
  cutter: "Cutter",
};

/** The fields of a page view a visit's filters read. */
type ViewLike = {
  id?: string | number;
  createdAt: string;
  referrer?: string | null;
  device?: string | null;
  os?: string | null;
  browser?: string | null;
  account?: string | null;
  country?: string | null;
  language?: string | null;
  view?: string | null;
  visit?: string | null;
  step?: number | null;
};

/** The fields of an action a visit's cutters read. */
type ActionLike = {
  name: string;
  visit?: string | null;
  shape?: string | null;
  origin?: string | null;
  ref?: string | null;
};

/** The key a page view's visit goes by – as journeysOf (stats/journeys.ts). */
export const visitKey = (row: ViewLike) =>
  (TRACKING.visits && row.visit) || row.view || String(row.id ?? row.createdAt);

/**
 * The cutter an action is about: its shape's fingerprint – for a short link
 * without a shape, the short link's own fingerprint where the admin knows
 * it (`shortCodes`). A template inserted is none: a template downloaded as
 * it is counts as someone's own drawing (Actions shows the templates).
 */
export const cutterKey = (
  action: ActionLike,
  shortCodes: ReadonlyMap<string, string>
): string | null => {
  if (action.name === "template" || action.origin === "template") return null;
  if (action.shape) return action.shape;
  if (action.origin === "short-link" && action.ref) {
    return shortCodes.get(action.ref) ?? `short:${action.ref}`;
  }
  return null;
};

/** What a visit is filtered by. */
export type VisitFacts = {
  deviceClass: string | null;
  /** The system and browser without versions – “iOS”, “Safari”. */
  os: string | null;
  browser: string | null;
  profile: string;
  source: string;
  country: string | null;
  language: string | null;
  account: string | null;
  cutters: Set<string>;
};

/** Every visit's facts, by its key: from its first page view, and its actions. */
export const visitFacts = (
  views: readonly ViewLike[],
  actions: readonly ActionLike[],
  shortCodes: ReadonlyMap<string, string>
) => {
  const firsts = new Map<string, ViewLike>();
  const accounts = new Map<string, string>();
  for (const row of views) {
    const key = visitKey(row);
    const first = firsts.get(key);
    if (
      !first ||
      (row.step ?? 0) < (first.step ?? 0) ||
      ((row.step ?? 0) === (first.step ?? 0) &&
        new Date(row.createdAt) < new Date(first.createdAt))
    ) {
      firsts.set(key, row);
    }
    if (row.account && !accounts.has(key))
      accounts.set(key, String(row.account));
  }
  const cutters = new Map<string, Set<string>>();
  for (const action of actions) {
    if (!action.visit) continue;
    const cutter = cutterKey(action, shortCodes);
    if (!cutter) continue;
    const set = cutters.get(action.visit) ?? new Set<string>();
    set.add(cutter);
    cutters.set(action.visit, set);
  }
  const facts = new Map<string, VisitFacts>();
  for (const [key, first] of firsts) {
    facts.set(key, {
      deviceClass: first.device || null,
      os: osFamily(first.os),
      browser: browserName(first.browser),
      profile: deviceProfile(first),
      source: first.referrer || "—",
      country: first.country || null,
      language: first.language || null,
      account: accounts.get(key) ?? null,
      cutters: cutters.get(key) ?? new Set(),
    });
  }
  return facts;
};

/** Whether a visit matches every filter – but `except`. */
export const matches = (
  facts: VisitFacts,
  filters: Filters,
  except?: FilterKey
): boolean =>
  (Object.entries(filters) as [FilterKey, string | undefined][]).every(
    ([key, value]) => {
      if (value === undefined || key === except) return true;
      switch (key) {
        case "login":
          return (value === "in") === Boolean(facts.account);
        case "cutter":
          return facts.cutters.has(value);
        default:
          return facts[key] === value;
      }
    }
  );

export const hasFilters = (filters: Filters) =>
  Object.values(filters).some((value) => value !== undefined);

/**
 * The page views and actions of the visits that match. An action without a
 * visit (older rows) belongs to none – it only counts while nothing is
 * filtered.
 */
export const applyFilters = <V extends ViewLike, A extends ActionLike>(
  views: readonly V[],
  actions: readonly A[],
  filters: Filters,
  shortCodes: ReadonlyMap<string, string>
): { views: V[]; actions: A[] } => {
  if (!hasFilters(filters)) return { views: [...views], actions: [...actions] };
  const facts = visitFacts(views, actions, shortCodes);
  const kept = new Set<string>();
  for (const [key, visit] of facts) {
    if (matches(visit, filters)) kept.add(key);
  }
  return {
    views: views.filter((row) => kept.has(visitKey(row))),
    actions: actions.filter(
      (action) =>
        action.visit !== undefined &&
        action.visit !== null &&
        kept.has(action.visit)
    ),
  };
};
