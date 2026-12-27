"use client";

import { useSyncExternalStore } from "react";
import { type AccountDeviceTotals, deviceTotals } from "../../account/devices";
import { accountTitle } from "../../account/labels";
import { modelOf } from "../../account/rules";
import { LOCALE, RETENTION_DAYS } from "../../stats/config";
import { sourceGroup } from "../../stats/device-class";
import { shapeFingerprint } from "../../stats/fingerprint";
import { applyFilters, type FilterKey, type Filters } from "./filters";

export type ViewRow = {
  id?: string | number;
  createdAt: string;
  path?: string | null;
  referrer?: string | null;
  device?: string | null;
  os?: string | null;
  browser?: string | null;
  /** The account logged in (its id) – only one that still exists. */
  account?: string | null;
  // The options in stats/config.ts – absent while switched off.
  country?: string | null;
  region?: string | null;
  city?: string | null;
  language?: string | null;
  campaign?: string | null;
  view?: string | null;
  visit?: string | null;
  step?: number | null;
  seconds?: number | null;
  endedAt?: string | null;
};

export type ActionRow = {
  id?: string | number;
  createdAt: string;
  name: string;
  path?: string | null;
  device?: string | null;
  /** The page load's visit – its page views share it (analytics.ts). */
  visit?: string | null;
  /** The creation's shape as a fingerprint (stats/fingerprint.ts). */
  shape?: string | null;
  /** Where the shape came from (stats/actions.ts `ORIGINS`). */
  origin?: string | null;
  /** A template's id or a short link's code. */
  ref?: string | null;
};

/**
 * A cutter the admin knows by name – a gallery card (by its link's shape),
 * a template, a short link – with a picture where there is one.
 */
export type KnownCutter = {
  name: string;
  kind: "Gallery card" | "Template" | "Online cookie";
  picture: string | null;
  /** A short link's code. */
  code?: string;
  /** Its document in the admin. */
  admin?: string;
  /** Where it opens on the site. */
  open?: string;
};

export type AnalyticsData = {
  views: ViewRow[];
  actions: ActionRow[];
  /** When the mail report went out last – the “Since last report” range. */
  lastDigestAt: string | null;
  /**
   * The device profiles accounts were used on, as totals – which profiles,
   * how many accounts each; the accounts' own lists are not kept here.
   */
  accountDevices: AccountDeviceTotals;
  /** Each account's name – its label as it is now (account/labels.ts). */
  accountNames: Map<string, string>;
  /**
   * The cutters known by name, by key: a shape's fingerprint, or
   * `template:<id>` (filters.ts `cutterKey`).
   */
  cutters: Map<string, KnownCutter>;
  /** A short link's code → its shape's fingerprint. */
  shortCodes: Map<string, string>;
};

// Rows are pruned after RETENTION_DAYS, which also bounds what is loaded.
export const DAYS = RETENTION_DAYS;
export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * One data state for all sections of the analytics global.
 *
 * The sections are UI fields of their own (each in its collapsible), which
 * Payload renders as siblings – no shared React context can be laid around
 * them. Without this store each would load the same 90 days again. Loaded
 * when the first section appears, on every opening; the old state stays
 * until the new one is there – no flicker back to “Loading”.
 */
type State = {
  data: AnalyticsData | null;
  busy: boolean;
  failed: boolean;
  /** The range EVERYTHING time-related in the global refers to. */
  range: Range;
  /** A bar from the chart (an hour, a day) narrowing Visitors and Actions. */
  focus: Focus | null;
  /** What every section is narrowed down to (filters.ts). */
  filters: Filters;
};

export type Focus = { from: number; to: number; label: string };

let state: State = {
  data: null,
  busy: false,
  failed: false,
  range: "today",
  focus: null,
  filters: {},
};
const listeners = new Set<() => void>();
let inflight: Promise<void> | null = null;

const update = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
};

const docs = async <T>(url: string): Promise<T[]> => {
  const response = await fetch(url, { credentials: "include" });
  return response.ok ? (((await response.json()).docs as T[]) ?? []) : [];
};

/**
 * The cutters the admin can name: templates by id, gallery cards and short
 * links by their shape's fingerprint – computed here the same way the
 * browser does (stats/fingerprint.ts). A short link's name, else its code.
 */
const knownCutters = async (
  templates: { id: string; name?: string | null; url?: string | null }[],
  gallery: {
    id?: string;
    name?: string | null;
    link?: string | null;
    picture?: { url?: string | null } | null;
  }[],
  shortLinks: {
    id?: string;
    code?: string | null;
    shape?: string | null;
    name?: string | null;
    preview?: {
      url?: string | null;
      sizes?: { thumbnail?: { url?: string | null } };
    } | null;
  }[]
) => {
  const cutters = new Map<string, KnownCutter>();
  const shortCodes = new Map<string, string>();
  for (const template of templates) {
    cutters.set(`template:${template.id}`, {
      name: template.name || "Template",
      kind: "Template",
      picture: template.url ?? null,
    });
  }
  try {
    for (const link of shortLinks) {
      if (!(link.code && link.shape)) continue;
      const key = await shapeFingerprint(link.shape);
      shortCodes.set(link.code, key);
      cutters.set(key, {
        name: link.name || link.code,
        kind: "Online cookie",
        // The preview large – the profile shows it big.
        picture:
          link.preview?.url ?? link.preview?.sizes?.thumbnail?.url ?? null,
        code: link.code,
        ...(link.id && {
          admin: `/admin/collections/online-cookies/${link.id}`,
        }),
        open: `/de#k=${encodeURIComponent(link.code)}`,
      });
    }
    // Gallery cards last: their names win – they are the ones people know.
    for (const card of gallery) {
      const model = card.link
        ? modelOf(new URL(card.link, "https://x").hash)
        : null;
      if (!model) continue;
      cutters.set(await shapeFingerprint(model), {
        name: card.name || "Cookie Cutter",
        kind: "Gallery card",
        picture: card.picture?.url ?? null,
        ...(card.id && { admin: `/admin/collections/gallery/${card.id}` }),
        ...(card.link && { open: card.link }),
      });
    }
  } catch {
    // No Web Crypto (not a secure context): the shapes stay unnamed.
  }
  return { cutters, shortCodes };
};

export const reloadAnalytics = (): Promise<void> => {
  if (inflight) return inflight;
  inflight = (async () => {
    const since = encodeURIComponent(
      new Date(Date.now() - DAYS * DAY_MS).toISOString()
    );
    try {
      const [
        views,
        actions,
        accounts,
        settingsResponse,
        templates,
        gallery,
        shortLinks,
      ] = await Promise.all([
        docs<ViewRow>(
          `/api/page-views?depth=0&limit=0&pagination=false&where[createdAt][greater_than_equal]=${since}`
        ),
        docs<ActionRow>(
          `/api/actions?depth=0&limit=0&pagination=false&where[createdAt][greater_than_equal]=${since}`
        ),
        // Only the accounts' labels and devices – of the devices only the
        // totals stay.
        docs<{ id: string; label?: string | null; devices?: unknown }>(
          "/api/accounts?depth=0&limit=0&pagination=false&select[label]=true&select[devices]=true"
        ),
        fetch("/api/globals/analytics", { credentials: "include" }),
        // The cutters known by name – their pictures too.
        docs<{ id: string; name?: string | null; url?: string | null }>(
          "/api/templates?depth=0&limit=0&pagination=false&locale=en"
        ),
        docs<{
          id?: string;
          name?: string | null;
          link?: string | null;
          picture?: { url?: string | null } | null;
        }>(
          "/api/gallery?depth=1&limit=0&pagination=false&select[name]=true&select[link]=true&select[picture]=true"
        ),
        docs<{
          id?: string;
          code?: string | null;
          shape?: string | null;
          name?: string | null;
          preview?: {
            url?: string | null;
            sizes?: { thumbnail?: { url?: string | null } };
          } | null;
        }>(
          "/api/online-cookies?depth=1&limit=0&pagination=false&select[code]=true&select[shape]=true&select[name]=true&select[preview]=true"
        ),
      ]);
      const { cutters, shortCodes } = await knownCutters(
        templates,
        gallery,
        shortLinks
      );
      const settings = settingsResponse.ok
        ? ((await settingsResponse.json()) as { lastDigestAt?: string | null })
        : {};
      const accountNames = new Map(
        accounts.map((row) => [String(row.id), accountTitle(row.label, row.id)])
      );
      update({
        data: {
          // A view linked to an account that is gone meanwhile (the cron
          // unlinks it by the next day) counts as anonymous already.
          // A source stored before its site got a group counts with it.
          views: views.map((row) => ({
            ...row,
            referrer: sourceGroup(row.referrer),
            ...(row.account &&
              !accountNames.has(String(row.account)) && { account: null }),
          })),
          actions,
          lastDigestAt: settings.lastDigestAt ?? null,
          accountDevices: deviceTotals(accounts.map((row) => row.devices)),
          accountNames,
          cutters,
          shortCodes,
        },
        failed: false,
      });
    } catch {
      update({ failed: true });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  // The first section on the page starts loading – and brings back the range
  // chosen last. Only here, not at module load: that runs in the server
  // render too, which has no localStorage.
  if (listeners.size === 1) {
    const stored = readRange();
    if (stored !== state.range) queueMicrotask(() => update({ range: stored }));
    reloadAnalytics();
  }
  return () => {
    listeners.delete(listener);
  };
};

/**
 * What the sections read: `data` narrowed down by the filters – the page
 * views and actions of the visits that match all of them – and `raw`, all
 * of it (totals that must not shrink, such as deleting). Worked out once per
 * change of data or filters.
 */
type View = State & { raw: AnalyticsData | null };
let seen: State | null = null;
let view: View = { ...state, raw: null };
let narrowed: {
  data: AnalyticsData | null;
  filters: Filters;
  out: AnalyticsData | null;
} = { data: null, filters: {}, out: null };
const snapshot = (): View => {
  if (seen === state) return view;
  seen = state;
  if (narrowed.data !== state.data || narrowed.filters !== state.filters) {
    const raw = state.data;
    narrowed = {
      data: raw,
      filters: state.filters,
      out: raw
        ? {
            ...raw,
            ...applyFilters(
              raw.views,
              raw.actions,
              state.filters,
              raw.shortCodes
            ),
          }
        : null,
    };
  }
  view = { ...state, data: narrowed.out, raw: state.data };
  return view;
};

export const useAnalytics = (): View =>
  useSyncExternalStore(subscribe, snapshot, snapshot);

// ─── Filters ─────────────────────────────────────────────────────────────────

/** A row clicked: narrows everything to it – clicked again, lifts it. */
export const toggleFilter = (key: FilterKey, value: string) =>
  update({
    filters: {
      ...state.filters,
      [key]: state.filters[key] === value ? undefined : value,
    },
  });

export const clearFilter = (key: FilterKey) =>
  update({ filters: { ...state.filters, [key]: undefined } });

export const clearFilters = () => update({ filters: {} });

// ─── Range ───────────────────────────────────────────────────────────────────

/**
 * “Today” from midnight, not the last 24 hours: the question is mostly “what
 * happened today”, and at 9 am half of last evening would belong to it.
 * “Since last report” is what the next mail report will contain, “all”
 * everything kept (RETENTION_DAYS).
 */
export type Range =
  | "today"
  | "yesterday"
  | "3d"
  | "7d"
  | "30d"
  | "report"
  | "all";
const RANGE_VALUES: Range[] = [
  "today",
  "yesterday",
  "3d",
  "7d",
  "30d",
  "report",
  "all",
];
const RANGE_KEY = "ccm-analytics-range";

const readRange = (): Range => {
  try {
    const value = localStorage.getItem(RANGE_KEY) as Range | null;
    if (value && RANGE_VALUES.includes(value)) return value;
  } catch {
    // No storage (private window, blocked) – then the default.
  }
  return "today";
};

// Another range lifts the bar selection: the bar would mostly not be in it.
export const setRange = (range: Range) => {
  update({ range, focus: null });
  try {
    localStorage.setItem(RANGE_KEY, range);
  } catch {
    // Remembering is comfort, not a must.
  }
};

export const setFocus = (focus: Focus | null) => update({ focus });

export const rangeOptions = (lastDigestAt: string | null) =>
  [
    { value: "today", label: "Today" },
    { value: "yesterday", label: "Yesterday" },
    { value: "3d", label: "3 days" },
    { value: "7d", label: "7 days" },
    { value: "30d", label: "30 days" },
    ...(lastDigestAt ? [{ value: "report", label: "Since last report" }] : []),
    { value: "all", label: `${DAYS} days` },
  ] as { value: Range; label: string }[];

// Midnight `days` calendar days ago – by the date, not 24-hour steps: at the
// clock change a day has 23 or 25 hours.
const midnight = (days: number, base = Date.now()): number => {
  const d = new Date(base);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return d.getTime();
};

const shiftDays = (t: number, days: number) => {
  const d = new Date(t);
  d.setDate(d.getDate() - days);
  return d.getTime();
};

export type Window = {
  /** [from, to) – `to` is “now” for open ranges. */
  from: number;
  to: number;
  /** Open = runs on until now (deleting hits new rows too). */
  open: boolean;
  label: string;
  /** Hours up to three days, days beyond. */
  grain: "hour" | "day";
  /** The same span before – for the comparison in the tiles. */
  previous: { from: number; to: number; label: string } | null;
};

const lastDays = (days: number, label: string): Window => {
  const now = Date.now();
  return {
    from: midnight(days - 1),
    to: now,
    open: true,
    label,
    grain: days <= 3 ? "hour" : "day",
    previous:
      days * 2 <= DAYS
        ? {
            from: midnight(days * 2 - 1),
            to: shiftDays(now, days),
            label: `the ${days} days before`,
          }
        : null,
  };
};

export const rangeWindow = (
  range: Range,
  lastDigestAt: string | null
): Window => {
  const now = Date.now();
  const since = lastDigestAt ? new Date(lastDigestAt).getTime() : null;
  switch (range) {
    case "today":
      return {
        from: midnight(0),
        to: now,
        open: true,
        label: "Today",
        grain: "hour",
        // Against yesterday UP TO THE SAME TIME: at 9 am against all of
        // yesterday, every morning would look like a slump.
        previous: {
          from: midnight(1),
          to: shiftDays(now, 1),
          label: "yesterday by now",
        },
      };
    case "yesterday":
      return {
        from: midnight(1),
        to: midnight(0),
        open: false,
        label: "Yesterday",
        grain: "hour",
        previous: {
          from: midnight(2),
          to: midnight(1),
          label: "the day before",
        },
      };
    case "3d":
      return lastDays(3, "Last 3 days");
    case "7d":
      return lastDays(7, "Last 7 days");
    case "30d":
      return lastDays(30, "Last 30 days");
    case "report":
      if (since) {
        return {
          from: since,
          to: now,
          open: true,
          label: `Since the last report (${new Date(since).toLocaleDateString(LOCALE)})`,
          grain: now - since <= 3 * DAY_MS ? "hour" : "day",
          previous: {
            from: since - (now - since),
            to: since,
            label: "the period before",
          },
        };
      }
      break;
  }
  // Everything stored. There is no period before: the prune cron deletes
  // older rows.
  return {
    from: now - DAYS * DAY_MS,
    to: now,
    open: true,
    label: `Last ${DAYS} days`,
    grain: "day",
    previous: null,
  };
};

// ─── Time slots ──────────────────────────────────────────────────────────────

const two = (n: number) => String(n).padStart(2, "0");
const weekdayDay = (d: Date) =>
  d.toLocaleDateString(LOCALE, {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });

/** An hour or a day of the range – where the charts count. */
export type Slot = {
  from: number;
  to: number;
  /** Axis label, shown where `tick` is set. */
  label: string;
  /** Long name: “Do., 09.10., 13:00–14:00”. */
  title: string;
  tick: boolean;
  /** Still running (this hour, today). */
  partial: boolean;
};

/**
 * The range in hours (up to three days) or days – EVERY one, even without
 * rows: without the empty ones the course would look denser than it was.
 * Counted on by the date, not fixed milliseconds: at the clock change a day
 * has 23 or 25 hours.
 */
export const timeSlots = (w: Window): Slot[] => {
  const floor = (t: number) => {
    const d = new Date(t);
    if (w.grain === "hour") d.setMinutes(0, 0, 0);
    else d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const multiDay = w.to - w.from > DAY_MS + 60 * 60 * 1000;
  const out: Slot[] = [];
  const cursor = new Date(floor(w.from));
  while (cursor.getTime() < w.to) {
    const from = cursor.getTime();
    const d = new Date(from);
    if (w.grain === "hour") {
      const h = d.getHours();
      cursor.setHours(cursor.getHours() + 1);
      out.push({
        from,
        to: cursor.getTime(),
        label: multiDay && h === 0 ? weekdayDay(d) : `${two(h)}:00`,
        title: `${weekdayDay(d)}, ${two(h)}:00–${two((h + 1) % 24)}:00`,
        tick: multiDay ? h % 12 === 0 : h % 3 === 0,
        partial: false,
      });
    } else {
      cursor.setDate(cursor.getDate() + 1);
      out.push({
        from,
        to: cursor.getTime(),
        label: d
          .toLocaleDateString(LOCALE, { day: "2-digit", month: "2-digit" })
          .replace(/\.$/, ""),
        title: weekdayDay(d),
        tick: true,
        partial: false,
      });
    }
  }
  const last = out.at(-1);
  if (w.open && last) last.partial = true;
  if (w.grain === "day" && out.length > 10) {
    const every = out.length > 40 ? 14 : 7;
    out.forEach((slot, i) => {
      slot.tick = i % every === 0 || i === out.length - 1;
    });
  }
  return out;
};

/** How many rows fall into each slot. */
export const countInSlots = (
  slots: Pick<Slot, "from" | "to">[],
  rows: { createdAt: string }[]
) => {
  const counts = slots.map(() => 0);
  if (slots.length === 0) return counts;
  const start = slots[0].from;
  for (const row of rows) {
    const at = new Date(row.createdAt).getTime();
    if (at < start) continue;
    // Slots are in order – a binary search would do, but they are few.
    const i = slots.findIndex((slot) => at >= slot.from && at < slot.to);
    if (i >= 0) counts[i]++;
  }
  return counts;
};

export const inWindow =
  (from: number, to: number) =>
  (row: { createdAt: string }): boolean => {
    const at = new Date(row.createdAt).getTime();
    return at >= from && at < to;
  };

/**
 * Runs an action (deleting) and reloads afterwards. While it runs, the
 * buttons in ALL sections are locked – they share the data, so also the
 * moment it is not right.
 */
const run = async (action: () => Promise<unknown>) => {
  update({ busy: true });
  try {
    await action();
    await reloadAnalytics();
  } finally {
    update({ busy: false });
  }
};

/**
 * Deletes page views and actions – those in the range or all. An open range
 * (until now) has no upper bound: what came in between loading and the click
 * belongs to it just as much.
 */
export const deleteRows = (
  window: Pick<Window, "from" | "to" | "open"> | "all"
) => {
  const iso = (t: number) => encodeURIComponent(new Date(t).toISOString());
  const where =
    window === "all"
      ? "where[createdAt][exists]=true"
      : `where[createdAt][greater_than_equal]=${iso(window.from)}${
          window.open ? "" : `&where[createdAt][less_than]=${iso(window.to)}`
        }`;
  return run(() =>
    Promise.all(
      ["page-views", "actions"].map((collection) =>
        fetch(`/api/${collection}?${where}`, {
          method: "DELETE",
          credentials: "include",
        })
      )
    )
  );
};
