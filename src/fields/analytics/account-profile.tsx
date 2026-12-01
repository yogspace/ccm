"use client";

import { LOCALE } from "../../stats/config";
import { countryName } from "../../stats/country-codes";
import { journeysOf } from "../../stats/journeys";
import { pathLabel } from "../../stats/page-names";
import { tally } from "../../stats/tally";
import { deviceProfile } from "../../stats/visit-matrix";
import { countryFlag } from "../../stats/visit-name";
import { BarList, InlineCounts } from "./charts";
import { useAnalytics } from "./data";
import { cutterKey, visitKey } from "./filters";
import { FUNNEL } from "./insights";
import { fmt, MUTED } from "./parts";
import { cutterLabel } from "./range";
import { sourceIcon } from "./source-icons";
import { VisitBrowser } from "./visit-browser";

const day = (t: number) =>
  new Date(t).toLocaleDateString(LOCALE, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

/**
 * One account across all its devices: every visit linked to it (with its
 * consent – logged in on at least one page) in the days kept, whatever the
 * range and filters say – the account as a whole. Its devices, the cutters
 * it opened, downloaded, kept and shared, where it came from, and the
 * visits themselves as trails, each opening in place.
 */
export const AccountProfile = ({ id, name }: { id: string; name: string }) => {
  const raw = useAnalytics().raw;
  if (!raw) return null;

  // Its visits: those with a page view linked to it – with all their views.
  const keys = new Set(
    raw.views
      .filter((view) => view.account && String(view.account) === id)
      .map(visitKey)
  );
  const views = raw.views.filter((view) => keys.has(visitKey(view)));
  const journeys = journeysOf(views, pathLabel);
  const actions = raw.actions.filter(
    (action) => action.visit && keys.has(action.visit)
  );

  // Its devices: each profile with how many visits and when last.
  const lastOn = new Map<string, number>();
  for (const view of views) {
    const at = new Date(view.createdAt).getTime();
    const profile = deviceProfile(view);
    lastOn.set(profile, Math.max(lastOn.get(profile) ?? 0, at));
  }
  const devices = tally(journeys.map((j) => j.device)).map(
    ([profile, value]) => ({
      name: profile,
      value,
      tag: lastOn.get(profile)
        ? `last ${day(lastOn.get(profile) ?? 0)}`
        : undefined,
    })
  );

  // Its cutters: opened, downloaded, kept, shared – by visit.
  const cutters = new Map<
    string,
    { opened: Set<string>; downloaded: Set<string>; kept: Set<string> }
  >();
  for (const action of actions) {
    const key = cutterKey(action, raw.shortCodes);
    if (!(key && action.visit)) continue;
    const row = cutters.get(key) ?? {
      opened: new Set<string>(),
      downloaded: new Set<string>(),
      kept: new Set<string>(),
    };
    if (action.name === "cutter-opened") row.opened.add(action.visit);
    if (FUNNEL.downloaded.has(action.name)) row.downloaded.add(action.visit);
    if (FUNNEL.kept.has(action.name)) row.kept.add(action.visit);
    cutters.set(key, row);
  }
  const cutterRows = [...cutters.entries()]
    .map(([key, row]) => ({
      name: raw.cutters.get(key)?.name ?? cutterLabel(key),
      value: new Set([...row.opened, ...row.downloaded, ...row.kept]).size,
      tag:
        [
          row.downloaded.size
            ? `${fmt(row.downloaded.size)}× downloaded`
            : null,
          row.kept.size ? `${fmt(row.kept.size)}× kept` : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
    }))
    .sort((a, b) => b.value - a.value);

  const sources = tally(journeys.map((j) => j.source)).map(
    ([source, value]) => ({
      name: source,
      value,
      icon: sourceIcon(source),
    })
  );
  const countries = tally(
    journeys.map((j) => j.country).filter((c): c is string => Boolean(c))
  ).map(([code, value]) => ({
    name: `${countryFlag(code)} ${countryName(code)}`.trim(),
    value,
  }));

  const starts = journeys.map((j) => j.start);
  const count = (names: Set<string>) =>
    actions.filter((action) => names.has(action.name)).length;
  const facts: [string, string][] = [
    ["Visits", fmt(journeys.length)],
    ["Page views", fmt(views.length)],
    ["Devices", fmt(devices.length)],
    ["Cutters", fmt(cutterRows.length)],
    ["Downloads", fmt(count(FUNNEL.downloaded))],
    ["Kept as cookie", fmt(count(new Set(["cookie-saved"])))],
    ...(starts.length
      ? ([
          ["First seen", day(Math.min(...starts))],
          ["Last seen", day(Math.max(...starts))],
        ] as [string, string][])
      : []),
  ];

  if (journeys.length === 0) {
    return (
      <p style={{ color: MUTED, fontSize: 13, margin: 0 }}>
        No visit linked to {name} in the days kept – only visits made logged in,
        with its consent, are.
      </p>
    );
  }

  return (
    <>
      <div className="stats-viz__visitor">
        <div className="stats-viz__visitor-about">
          <dl className="stats-viz__facts">
            {facts.map(([label, value]) => (
              <div className="stats-viz__fact" key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h4 className="stats-viz__eyebrow">Devices</h4>
          <BarList bars={false} entries={devices} legend={false} limit={6} />
        </div>
        <section className="stats-viz__visitor-path">
          <h4 className="stats-viz__eyebrow">Cutters</h4>
          {cutterRows.length > 0 ? (
            <BarList
              bars={false}
              entries={cutterRows}
              legend={false}
              limit={8}
            />
          ) : (
            <p style={{ color: MUTED, fontSize: 13, margin: 0 }}>
              None yet – counted since the fingerprint of a shape is sent.
            </p>
          )}
          <div style={{ height: 16 }} />
          <h4 className="stats-viz__eyebrow">Where it came from</h4>
          <InlineCounts entries={sources} />
          {countries.length > 0 && (
            <>
              <div style={{ height: 16 }} />
              <h4 className="stats-viz__eyebrow">Countries</h4>
              <InlineCounts entries={countries} />
            </>
          )}
        </section>
      </div>
      <h4 className="stats-viz__eyebrow" style={{ marginTop: 20 }}>
        Visits · {fmt(journeys.length)} · last days kept
      </h4>
      <VisitBrowser journeys={journeys} within={name} />
    </>
  );
};
