"use client";

import { countryName } from "../../stats/country-codes";
import { journeysOf } from "../../stats/journeys";
import { pathLabel } from "../../stats/page-names";
import { tally } from "../../stats/tally";
import { countryFlag } from "../../stats/visit-name";
import { DeviceColumns, InlineCounts } from "./charts";
import { cutterRows, originsOf, rate, visitsOf } from "./cutter-data";
import { Thumb } from "./cutter-thumb";
import { inWindow, rangeWindow, useAnalytics } from "./data";
import { visitKey } from "./filters";
import { Overlay } from "./journey-overlay";
import { Figures, fmt, Loading } from "./parts";
import { cutterLabel } from "./range";
import { sourceIcon } from "./source-icons";
import { VisitBrowser } from "./visit-browser";

/**
 * A cutter's profile: its picture large, what was done with it, where its
 * visitors came from (sources, devices, countries) and the visitors
 * themselves – each opens its own profile in this one's place. In the range
 * from the sidebar, as the list it was opened from; opened from a visit
 * outside it, over all the days kept.
 */
export const CutterProfile = ({ cutterKey: key }: { cutterKey: string }) => {
  const { data, range, focus } = useAnalytics();
  if (!data) {
    return (
      <Overlay title="Cutter">
        <Loading />
      </Overlay>
    );
  }

  const w = rangeWindow(range, data.lastDigestAt);
  const inRange = focus
    ? inWindow(focus.from, focus.to)
    : inWindow(w.from, w.open ? Number.POSITIVE_INFINITY : w.to);
  const ranged = cutterRows(data.actions.filter(inRange), data.shortCodes).get(
    key
  );
  const row =
    ranged ?? cutterRows(data.actions, data.shortCodes).get(key) ?? null;
  const scope = ranged ? (focus?.label ?? w.label) : "all days kept";

  const known = data.cutters.get(key);
  const name = known?.name ?? cutterLabel(key);
  const visits = row ? visitsOf(row) : new Set<string>();
  const own = data.views.filter((view) => visits.has(visitKey(view)));
  const journeys = journeysOf(own, pathLabel);
  const sources = tally(journeys.map((j) => j.source)).map(
    ([source, value]) => ({
      name: source,
      value,
      icon: sourceIcon(source),
    })
  );
  const devices = tally(journeys.map((j) => j.device)).map(
    ([device, value]) => ({ name: device, value })
  );
  const countries = tally(
    journeys.map((j) => j.country).filter((c): c is string => Boolean(c))
  ).map(([code, value]) => ({
    name: `${countryFlag(code)} ${countryName(code)}`.trim(),
    value,
  }));

  const figures: [string, string][] = row
    ? [
        ["opened", fmt(row.opened.size)],
        ["downloaded", fmt(row.downloaded.size)],
        ["download rate", rate(row)],
        ["kept as cookie", fmt(row.kept.size)],
        ["shared", fmt(row.shared.size)],
      ]
    : [];
  const via = row ? originsOf(row).join(", ") : "";

  return (
    <Overlay
      aside={
        (known?.open || known?.admin) && (
          <>
            {known?.open && (
              <a
                className="stats-viz__pill"
                href={known.open}
                rel="noreferrer"
                target="_blank"
              >
                Open ↗
              </a>
            )}
            {known?.admin && (
              <a className="stats-viz__pill" href={known.admin}>
                In the admin →
              </a>
            )}
          </>
        )
      }
      icon={<Thumb cutterKey={key} known={known} name={name} size={56} />}
      maxWidth={900}
      subtitle={[
        known?.kind ?? "Own drawing",
        known?.code ?? null,
        `${fmt(visits.size)} ${visits.size === 1 ? "visit" : "visits"}`,
        scope,
      ]
        .filter(Boolean)
        .join(" · ")}
      title={name}
    >
      <div
        className={
          known?.picture
            ? "stats-viz__profile-top"
            : "stats-viz__profile-top stats-viz__profile-top--bare"
        }
      >
        {known?.picture && (
          <img alt={name} className="stats-viz__hero" src={known.picture} />
        )}
        <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
          {row ? (
            <Figures items={figures} />
          ) : (
            <p className="stats-viz__quiet">
              Nothing done with it in the days kept.
            </p>
          )}
          {via && <p className="stats-viz__quiet">Opened via {via}</p>}
        </div>
      </div>

      {journeys.length > 0 && (
        <div className="stats-viz__profile-cols">
          <section>
            <h4 className="stats-viz__eyebrow">Where its visitors came from</h4>
            <InlineCounts entries={sources} />
            {countries.length > 0 && (
              <>
                <h4 className="stats-viz__eyebrow">Countries</h4>
                <InlineCounts entries={countries} />
              </>
            )}
          </section>
          <section>
            <h4 className="stats-viz__eyebrow">Devices</h4>
            <DeviceColumns entries={devices}>
              {(list) => <InlineCounts entries={list} />}
            </DeviceColumns>
          </section>
        </div>
      )}

      {journeys.length > 0 && (
        <section className="stats-viz__profile-section">
          <h4 className="stats-viz__eyebrow">
            Visitors · {fmt(journeys.length)}
          </h4>
          <VisitBrowser inside journeys={journeys} />
        </section>
      )}
    </Overlay>
  );
};
