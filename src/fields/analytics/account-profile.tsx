"use client";

import Link from "next/link";
import { LOCALE } from "../../stats/config";
import { countryName } from "../../stats/country-codes";
import { FUNNEL } from "../../stats/funnel";
import { type Journey, journeysOf } from "../../stats/journeys";
import { pathLabel } from "../../stats/page-names";
import { tally } from "../../stats/tally";
import { deviceProfile } from "../../stats/visit-matrix";
import { countryFlag } from "../../stats/visit-name";
import { NameChip } from "../name-chip";
import { BarList, DeviceColumns, InlineCounts } from "./charts";
import { CutterLinks } from "./cutter-thumb";
import { useAnalytics } from "./data";
import { cutterKey, visitKey } from "./filters";
import { Overlay } from "./journey-overlay";
import { Figures, fmt, MUTED } from "./parts";
import { useOpenProfile } from "./profile-nav";
import { sourceIcon } from "./source-icons";
import { trailOf, useVisitActions } from "./trail";

/** The account in the admin – from a visitor's or the account's profile. */
export const AccountLink = ({ id }: { id: string }) => (
  <Link className="stats-viz__pill" href={`/admin/collections/accounts/${id}`}>
    Open account →
  </Link>
);

/** An account's profile as a page of its own (profile-stack.tsx). */
export const AccountPage = ({ id }: { id: string }) => {
  const name = useAnalytics().data?.accountNames.get(id) ?? "Account";
  return (
    <Overlay
      aside={<AccountLink id={id} />}
      icon={<NameChip account name={name} size={56} />}
      maxWidth={900}
      subtitle="Account · all its visits, on every device"
      title={name}
    >
      <AccountProfile id={id} name={name} />
    </Overlay>
  );
};

/** A day's heading: “Today”, “Yesterday”, else “Fri, 27.11.”. */
const dayLabel = (t: number) => {
  const d = new Date(t);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(LOCALE, {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
};

const clock = (t: number) =>
  new Date(t).toLocaleTimeString(LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * The account's visits by day – what it did, and nothing it says above
 * already: the time, the device without its class word, where it came
 * from, and its trail. Each opens the visit's own profile.
 */
const VisitDays = ({ journeys }: { journeys: Journey[] }) => {
  const data = useAnalytics().raw;
  const byVisit = useVisitActions();
  const open = useOpenProfile();
  const days = new Map<string, Journey[]>();
  for (const journey of journeys) {
    const key = new Date(journey.start).toDateString();
    days.set(key, [...(days.get(key) ?? []), journey]);
  }
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {[...days.values()].map((visits) => (
        <section key={visits[0].key} style={{ display: "grid", gap: 6 }}>
          <h5
            style={{
              color: MUTED,
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.06em",
              margin: 0,
              textTransform: "uppercase",
            }}
          >
            {dayLabel(visits[0].start)}
          </h5>
          {visits.map((journey) => {
            const actions = byVisit.get(journey.key) ?? [];
            const trail = data
              ? trailOf(actions, data.cutters, data.shortCodes)
              : "";
            return (
              <button
                aria-haspopup="dialog"
                className="stats-viz__day-visit"
                key={journey.key}
                onClick={() => open({ kind: "visit", key: journey.key })}
                type="button"
              >
                <span
                  style={{
                    color: MUTED,
                    fontSize: 12,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {clock(journey.start)}
                </span>
                <span style={{ display: "grid", gap: 2, minWidth: 0 }}>
                  <span
                    style={{
                      alignItems: "center",
                      color: "var(--theme-elevation-800)",
                      display: "flex",
                      flexWrap: "wrap",
                      fontSize: 13,
                      gap: "4px 10px",
                    }}
                  >
                    {trail || (
                      <span style={{ color: MUTED }}>
                        {journey.pages.join(" → ")}
                      </span>
                    )}
                  </span>
                  <span
                    style={{
                      alignItems: "center",
                      color: MUTED,
                      display: "flex",
                      flexWrap: "wrap",
                      fontSize: 11.5,
                      gap: "4px 8px",
                    }}
                  >
                    {journey.device.split(" · ").slice(1).join(" · ") ||
                      journey.device}
                    {journey.source && journey.source !== "—" && (
                      <span
                        style={{
                          alignItems: "center",
                          display: "inline-flex",
                          gap: 4,
                        }}
                      >
                        · {sourceIcon(journey.source)} {journey.source}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
};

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
      key,
      visits: new Set([...row.opened, ...row.downloaded, ...row.kept]).size,
      note:
        [
          row.opened.size ? `opened ${fmt(row.opened.size)}×` : null,
          row.downloaded.size
            ? `downloaded ${fmt(row.downloaded.size)}×`
            : null,
          row.kept.size ? `kept ${fmt(row.kept.size)}×` : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
    }))
    .sort((a, b) => b.visits - a.visits);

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
  const figures: [string, string][] = [
    ["visits", fmt(journeys.length)],
    ["page views", fmt(views.length)],
    ["devices", fmt(devices.length)],
    ["cutters", fmt(cutterRows.length)],
    ["downloads", fmt(count(FUNNEL.downloaded))],
    ["kept as cookie", fmt(count(new Set(["cookie-saved"])))],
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
      <div style={{ display: "grid", gap: 10 }}>
        <Figures items={figures} />
        <p className="stats-viz__quiet">
          First seen {day(Math.min(...starts))} · last seen{" "}
          {day(Math.max(...starts))}
        </p>
      </div>
      <div className="stats-viz__profile-cols">
        <section>
          <h4 className="stats-viz__eyebrow">Its cutters</h4>
          {cutterRows.length > 0 ? (
            <CutterLinks items={cutterRows} />
          ) : (
            <p className="stats-viz__quiet">
              None yet – counted since the fingerprint of a shape is sent.
            </p>
          )}
        </section>
        <section>
          <h4 className="stats-viz__eyebrow">Where it came from</h4>
          <InlineCounts entries={sources} />
          {countries.length > 0 && (
            <>
              <h4 className="stats-viz__eyebrow">Countries</h4>
              <InlineCounts entries={countries} />
            </>
          )}
        </section>
      </div>
      <section className="stats-viz__profile-section">
        <h4 className="stats-viz__eyebrow">Devices</h4>
        <DeviceColumns entries={devices}>
          {(list) => <BarList bars={false} entries={list} legend={false} />}
        </DeviceColumns>
      </section>
      <section className="stats-viz__profile-section">
        <h4 className="stats-viz__eyebrow">
          Visits · {fmt(journeys.length)} · last days kept
        </h4>
        <VisitDays journeys={journeys} />
      </section>
    </>
  );
};
