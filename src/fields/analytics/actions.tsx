"use client";

import { ACTION_GROUPS, ACTION_NAMES, actionLabel } from "../../stats/actions";
import { pageOnly } from "../../stats/page-names";
import { tally } from "../../stats/tally";
import { type BarEntry, BarList, barTable, ChartCard, Key } from "./charts";
import { inWindow, rangeWindow, useAnalytics } from "./data";
import { fmt, Loading, MUTED, Note, TEXT } from "./parts";

const grouped = new Set(ACTION_GROUPS.flatMap((group) => group.names));
const ALL_GROUPS = [
  ...ACTION_GROUPS.map(({ title, names }) => ({ title: title.en, names })),
  {
    title: "Other",
    names: ACTION_NAMES.filter((name) => !grouped.has(name)),
  },
];

/**
 * What people did, by group (stats/actions.ts) – in the
 * range from the sidebar (or the hour or day chosen in the chart), each
 * against the same span before, and where it happened. Which device: the
 * Devices ring in Visitors narrows everything, these too.
 */
export const AnalyticsActions = () => {
  const { data, range, focus } = useAnalytics();
  if (!data) return <Loading />;

  const w = rangeWindow(range, data.lastDigestAt);
  const inRange = focus
    ? inWindow(focus.from, focus.to)
    : inWindow(w.from, w.open ? Number.POSITIVE_INFINITY : w.to);
  const actions = data.actions.filter(inRange);
  const previous =
    !focus && w.previous
      ? new Map(
          tally(
            data.actions
              .filter(inWindow(w.previous.from, w.previous.to))
              .map((row) => row.name)
          )
        )
      : null;
  const counts = new Map(tally(actions.map((row) => row.name)));

  // In each group's fixed order, only what happened (now or before).
  const groups = ALL_GROUPS.map((group) => ({
    title: group.title,
    entries: group.names
      .filter((name) => counts.has(name) || previous?.has(name))
      .map(
        (name): BarEntry => ({
          name: actionLabel(name),
          value: counts.get(name) ?? 0,
          ...(previous && { before: previous.get(name) ?? 0 }),
        })
      ),
  })).filter((group) => group.entries.length > 0);
  const all = groups.flatMap((group) => group.entries);
  // One scale for every group: bars in different groups compare too.
  const max = Math.max(
    1,
    ...all.map((entry) => Math.max(entry.value, entry.before ?? 0))
  );

  // Which templates are used – by the visits that inserted each.
  const perTemplate = new Map<string, Set<string>>();
  for (const row of actions) {
    if (row.name !== "template" || !row.ref) continue;
    const visits = perTemplate.get(row.ref) ?? new Set<string>();
    visits.add(row.visit ?? String(row.id ?? row.createdAt));
    perTemplate.set(row.ref, visits);
  }
  const templates: BarEntry[] = [...perTemplate.entries()]
    .map(([ref, visits]) => ({
      name: data.cutters.get(`template:${ref}`)?.name ?? "Template",
      value: visits.size,
      key: ref,
    }))
    .sort((a, b) => b.value - a.value);
  const untold = actions.filter(
    (row) => row.name === "template" && !row.ref
  ).length;

  // Editor or card – the language would only double the rows.
  const pages = tally(actions.map((row) => pageOnly(row.path ?? "—"))).map(
    ([name, value]) => ({ name, value })
  );

  return (
    <div className="stats-viz">
      <Note>
        {focus ? focus.label : w.label} · {fmt(actions.length)} actions
        {previous && w.previous && (
          <span style={{ color: MUTED }}>
            {" "}
            – “before” is {w.previous.label}
          </span>
        )}
      </Note>
      {all.length === 0 ? (
        <Note>Nothing done in this time range.</Note>
      ) : (
        <>
          <ChartCard
            aside={
              previous && (
                <Key color="var(--viz-before)" line>
                  before
                </Key>
              )
            }
            table={barTable(all, "Action")}
            title="What people did"
          >
            <div
              style={{
                display: "grid",
                gap: "18px 32px",
                gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              }}
            >
              {groups.map((group) => (
                <div key={group.title}>
                  <h5
                    style={{
                      color: TEXT,
                      fontSize: 11,
                      fontWeight: 600,
                      letterSpacing: "0.06em",
                      margin: "0 0 10px",
                      textTransform: "uppercase",
                    }}
                  >
                    {group.title}
                  </h5>
                  {/* Bars in every group – they share one scale. */}
                  <BarList
                    bars
                    entries={group.entries}
                    legend={false}
                    limit={20}
                    max={max}
                  />
                </div>
              ))}
            </div>
          </ChartCard>
          {/* Which device: the Devices ring in Visitors filters this too. */}
          {actions.length > 0 && (
            <div className="stats-viz__grid">
              <ChartCard table={barTable(pages, "Page")} title="On which page">
                <BarList entries={pages} />
              </ChartCard>
              <ChartCard
                aside="visits that inserted it"
                table={barTable(templates, "Template")}
                title="Templates"
              >
                {templates.length > 0 ? (
                  <BarList bars={false} entries={templates} />
                ) : (
                  <p style={{ color: MUTED, fontSize: 13, margin: 0 }}>
                    No template inserted in this range.
                  </p>
                )}
                {untold > 0 && (
                  <p style={{ color: MUTED, fontSize: 12, margin: "10px 0 0" }}>
                    {fmt(untold)} more from before it was noted which one.
                  </p>
                )}
              </ChartCard>
            </div>
          )}
        </>
      )}
    </div>
  );
};
