"use client";

import { TRACKING } from "../../stats/config";
import { journeysOf } from "../../stats/journeys";
import { pathLabel } from "../../stats/page-names";
import { tally } from "../../stats/tally";
import { browserName, deviceProfile, osFamily } from "../../stats/visit-matrix";
import {
  BarList,
  barTable,
  browserSlices,
  ChartCard,
  DeviceColumns,
  deviceSlices,
  pageSlices,
  Ring,
  type Slice,
  systemSlices,
} from "./charts";
import {
  inWindow,
  rangeWindow,
  setFocus,
  toggleFilter,
  useAnalytics,
} from "./data";
import type { FilterKey } from "./filters";
import { accountCount, fmt, Loading, MUTED, Note, ResetChip } from "./parts";
import { ProfileHost } from "./profile-stack";
import { sourceIcon } from "./source-icons";
import { VisitBrowser } from "./visit-browser";

/** A ring of page views whose parts filter – all but “Other”. */
const FilterRing = ({
  title,
  what,
  slices,
  filter,
  picked,
  ranked = false,
}: {
  title: string;
  /** The first column of the table – “System”. */
  what: string;
  slices: Slice[];
  filter: FilterKey;
  picked: string | null;
  /** The legend most first (`Ring`). */
  ranked?: boolean;
}) => (
  <ChartCard
    table={{
      head: [what, "Page views"],
      rows: slices.map((slice) => [slice.name, slice.value]),
    }}
    title={title}
  >
    <Ring
      onPick={(slice) =>
        slice.name !== "Other" && toggleFilter(filter, slice.name)
      }
      picked={picked}
      ranked={ranked}
      slices={slices}
      unit="page views"
    />
  </ChartCard>
);

/**
 * Who opened what – on which devices, and where they came from. In the
 * range from the sidebar, the same as in Overview, so the numbers here add
 * up to those there. The hour or day chosen in the chart narrows down
 * (`focus`).
 *
 * The pages as a ring – a slice per page and language: the site has only
 * the editor and the card, so a grid of pages against visitors or paths
 * through the site would say less than this. The device profiles as a
 * ranking with their views logged in, tagged with how many accounts were
 * used on each (a total – it says nothing about a single view). With
 * `TRACKING.visits` the visitors follow as a list (made-up names from the
 * random visit id, logged-in ones by their account) – a click opens one.
 */
export const AnalyticsVisitors = () => {
  const { data, range, focus, filters } = useAnalytics();
  if (!data) return <Loading />;

  const w = rangeWindow(range, data.lastDigestAt);
  const inRange = focus
    ? inWindow(focus.from, focus.to)
    : inWindow(w.from, w.open ? Number.POSITIVE_INFINITY : w.to);
  const views = data.views.filter(inRange);

  // With `visits`: the views as visits – only those with a visit id. Older
  // ones stay in the counts above, but have no visitor.
  const journeys = TRACKING.visits
    ? journeysOf(
        views.filter((row) => row.visit),
        pathLabel
      )
    : [];

  // Sources without internal navigation – it says nothing about where people
  // came from and would dwarf everything else.
  const sources = tally(
    views.filter((r) => r.referrer !== "internal").map((r) => r.referrer)
  ).map(([name, value]) => ({ name, value, icon: sourceIcon(name) }));
  const pages = pageSlices(views.map((row) => row.path));
  const devices = deviceSlices(views.map((row) => row.device));
  const systems = systemSlices(views.map((row) => osFamily(row.os)));
  const browsers = browserSlices(views.map((row) => browserName(row.browser)));
  // The campaign (`TRACKING.campaigns`) only where the first page had one.
  const campaigns = tally(
    views.filter((row) => row.campaign).map((row) => row.campaign)
  ).map(([name, value]) => ({ name, value }));

  // Device profiles – class, system, browser as one name, as accounts keep
  // them too (account/devices.ts). Logged in: a view linked to an account.
  const loggedIn = new Map<string, number>();
  for (const row of views) {
    if (!row.account) continue;
    const name = deviceProfile(row);
    loggedIn.set(name, (loggedIn.get(name) ?? 0) + 1);
  }
  const loggedInViews = [...loggedIn.values()].reduce((a, b) => a + b, 0);
  const profiles = tally(views.map(deviceProfile)).map(([name, value]) => {
    const accounts = data.accountDevices.profiles.get(name) ?? 0;
    const signedIn = loggedIn.get(name) ?? 0;
    const about = [
      accounts ? `used by ${accountCount(accounts)}` : null,
      signedIn ? `${fmt(signedIn)} views logged in` : null,
    ].filter(Boolean);
    return {
      name,
      value,
      accounts,
      signedIn,
      tag: accounts ? accountCount(accounts) : undefined,
      title: about.length ? `${name} (${about.join(", ")})` : name,
    };
  });
  const signedInVisitors = journeys.filter((j) => j.account).length;

  // Logged in or not, and which account – by visit, as filters.
  const loginRows = [
    { name: "Logged in", key: "in", value: signedInVisitors },
    {
      name: "Not logged in",
      key: "out",
      value: journeys.length - signedInVisitors,
    },
  ];

  return (
    <div className="stats-viz">
      {focus ? (
        <div
          style={{
            alignItems: "center",
            display: "flex",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 16,
          }}
        >
          <span style={{ color: "var(--theme-elevation-800)", fontSize: 13 }}>
            Only <strong>{focus.label}</strong> (from the chart) ·{" "}
            {fmt(views.length)} page views
          </span>
          <ResetChip
            onReset={() => setFocus(null)}
            title={`Back to the whole range (${w.label})`}
          />
        </div>
      ) : null}

      {views.length === 0 ? (
        <Note>No page views in this time range.</Note>
      ) : (
        <>
          <div className="stats-viz__grid">
            <ChartCard
              table={{
                head: ["Page", "Page views"],
                rows: pages.map((slice) => [slice.name, slice.value]),
              }}
              title="Pages"
            >
              <Ring slices={pages} unit="page views" />
            </ChartCard>
            <FilterRing
              filter="deviceClass"
              picked={filters.deviceClass ?? null}
              slices={devices}
              title="Devices"
              what="Device"
            />
          </div>
          {/* Most used first, by page view – without versions; the device
              profiles below keep class, system and browser together. */}
          <div className="stats-viz__grid">
            <FilterRing
              filter="os"
              picked={filters.os ?? null}
              ranked
              slices={systems}
              title="Systems"
              what="System"
            />
            <FilterRing
              filter="browser"
              picked={filters.browser ?? null}
              ranked
              slices={browsers}
              title="Browsers"
              what="Browser"
            />
          </div>
          <ChartCard
            aside="without internal navigation"
            table={barTable(sources, "Source")}
            title="Sources"
          >
            <BarList
              entries={sources}
              onPick={(entry) => toggleFilter("source", entry.name)}
              picked={filters.source ?? null}
            />
          </ChartCard>
          <ChartCard
            aside={`${fmt(loggedInViews)} of ${fmt(views.length)} page views logged in`}
            table={{
              head: ["Device profile", "Page views", "Logged in", "Accounts"],
              rows: profiles.map((p) => [
                p.name,
                p.value,
                p.signedIn,
                p.accounts,
              ]),
            }}
            title="Device profiles"
          >
            <DeviceColumns entries={profiles}>
              {(list, max) => (
                <BarList
                  bars
                  entries={list}
                  max={max}
                  onPick={(entry) =>
                    toggleFilter("profile", entry.key ?? entry.name)
                  }
                  picked={filters.profile ?? null}
                />
              )}
            </DeviceColumns>
            <p style={{ color: MUTED, fontSize: 12, margin: "10px 0 0" }}>
              The tag: how many accounts were used on the profile, from the
              accounts' own devices.
            </p>
          </ChartCard>
          {TRACKING.visits && (
            <ChartCard
              aside="by visit"
              table={barTable(loginRows, "Visits")}
              title="Logged in"
            >
              {/* One line: the share, and the two halves as filters. */}
              <p
                style={{
                  color: "var(--theme-elevation-800)",
                  fontSize: 14,
                  margin: "0 0 12px",
                }}
              >
                <strong style={{ color: "var(--theme-elevation-1000)" }}>
                  {fmt(signedInVisitors)}
                </strong>{" "}
                of {fmt(journeys.length)} visits logged in
                {journeys.length > 0 && (
                  <span style={{ color: MUTED }}>
                    {" "}
                    ({Math.round((signedInVisitors / journeys.length) * 100)} %)
                  </span>
                )}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {loginRows.map((row) => {
                  const on = filters.login === row.key;
                  return (
                    <button
                      aria-pressed={on}
                      key={row.key}
                      onClick={() => toggleFilter("login", row.key)}
                      style={{
                        background: on ? "var(--theme-elevation-150)" : "none",
                        border: "1px solid var(--theme-elevation-150)",
                        borderRadius: 999,
                        color: "var(--theme-elevation-800)",
                        cursor: "pointer",
                        font: "inherit",
                        fontSize: 12,
                        padding: "3px 12px",
                      }}
                      title={
                        on
                          ? "Lift the filter"
                          : `Only visits ${row.name.toLowerCase()}`
                      }
                      type="button"
                    >
                      {row.name}{" "}
                      <strong style={{ color: "var(--theme-elevation-1000)" }}>
                        {fmt(row.value)}
                      </strong>
                    </button>
                  );
                })}
              </div>
              <p style={{ color: MUTED, fontSize: 12, margin: "10px 0 0" }}>
                Only visits linked to an account with its consent – all others
                stay anonymous. Which account: the visitors below.
              </p>
            </ChartCard>
          )}
          {TRACKING.campaigns && (
            <ChartCard
              aside="source · medium · campaign"
              table={barTable(campaigns, "Campaign")}
              title="Campaigns"
            >
              <BarList entries={campaigns} />
            </ChartCard>
          )}
          {journeys.length > 0 && (
            <ChartCard
              aside={
                signedInVisitors > 0
                  ? `${fmt(signedInVisitors)} logged in · click one for the path`
                  : "click one for the path"
              }
              title="Visitors"
            >
              <ProfileHost>
                <VisitBrowser groupAccounts journeys={journeys} />
              </ProfileHost>
            </ChartCard>
          )}
        </>
      )}
    </div>
  );
};
