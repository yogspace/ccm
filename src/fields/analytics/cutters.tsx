"use client";

import { Filter } from "lucide-react";
import { ChartCard } from "./charts";
import {
  aboutOf,
  type CutterRow,
  cutterRows,
  rate,
  visitsOf,
} from "./cutter-data";
import { Thumb } from "./cutter-thumb";
import { inWindow, rangeWindow, toggleFilter, useAnalytics } from "./data";
import { fmt, INK, LINE, Loading, MUTED, Note, TEXT } from "./parts";
import { useOpenProfile } from "./profile-nav";
import { ProfileHost } from "./profile-stack";
import { cutterLabel } from "./range";

/**
 * Which cutters people open, download, keep and share – someone's own
 * drawings and the online cookies – by the fingerprint of their shape
 * (stats/fingerprint.ts), never the shape itself. Online cookies (and gallery
 * cards, by their link) by name and picture; a drawing of someone's own as
 * “#a3f2”, those seen just once only counted. Each counts visits, not
 * clicks (cutter-data.ts). A template downloaded as it is counts as an own
 * drawing; which templates are used, Actions shows. A row opens its
 * profile (cutter-profile.tsx); the funnel at its end narrows everything
 * down to its visits.
 */
export const AnalyticsCutters = () => (
  <div className="stats-viz">
    <ProfileHost>
      <CutterList />
    </ProfileHost>
  </div>
);

const CutterList = () => {
  const { data, range, focus, filters } = useAnalytics();
  const open = useOpenProfile();
  if (!data) return <Loading />;

  const w = rangeWindow(range, data.lastDigestAt);
  const inRange = focus
    ? inWindow(focus.from, focus.to)
    : inWindow(w.from, w.open ? Number.POSITIVE_INFINITY : w.to);
  const rows = cutterRows(data.actions.filter(inRange), data.shortCodes);

  const reach = (row: CutterRow) => visitsOf(row).size;
  const all = [...rows.values()].sort(
    (a, b) => reach(b) - reach(a) || b.downloaded.size - a.downloaded.size
  );
  // Someone's own drawing seen in one visit only: counted, not listed.
  const once = all.filter(
    (row) => !data.cutters.has(row.key) && reach(row) <= 1
  );
  const listed = all.filter((row) => !once.includes(row));

  if (all.length === 0) {
    return (
      <Note>
        No cutters in this range – they are counted since the fingerprint of
        their shape is sent along.
      </Note>
    );
  }

  return (
    <ChartCard
      aside="visits · opened · downloaded · rate"
      table={{
        head: ["Cutter", "Kind", "Opened", "Downloaded", "Kept", "Shared"],
        rows: listed.map((row) => [
          data.cutters.get(row.key)?.name ?? cutterLabel(row.key),
          data.cutters.get(row.key)?.kind ?? "Own drawing",
          row.opened.size,
          row.downloaded.size,
          row.kept.size,
          row.shared.size,
        ]),
      }}
      title="Cutters"
    >
      <div className="stats-viz__cutters">
        <div
          aria-hidden="true"
          className="stats-viz__cutter-head"
          style={{
            color: MUTED,
            display: "grid",
            fontSize: 11,
            gap: 10,
            gridTemplateColumns: COLUMNS,
            padding: "0 6px 4px",
          }}
        >
          <span />
          <span>Cutter</span>
          <span style={{ textAlign: "right" }}>Opened</span>
          <span style={{ textAlign: "right" }}>Downloaded</span>
          <span style={{ textAlign: "right" }}>Rate</span>
          <span />
        </div>
        <ul
          style={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: "minmax(0, 1fr)",
            listStyle: "none",
            margin: 0,
            padding: 0,
          }}
        >
          {listed.slice(0, 20).map((row) => {
            const known = data.cutters.get(row.key);
            const name = known?.name ?? cutterLabel(row.key);
            const filtered = filters.cutter === row.key;
            return (
              <li
                key={row.key}
                style={{
                  alignItems: "center",
                  display: "grid",
                  gap: 10,
                  gridTemplateColumns: "minmax(0, 1fr) 32px",
                }}
              >
                {/* The row opens its profile … */}
                <button
                  aria-haspopup="dialog"
                  className="stats-viz__pick stats-viz__cutter-row"
                  onClick={() => open({ kind: "cutter", key: row.key })}
                  style={{
                    alignItems: "center",
                    display: "grid",
                    gap: 10,
                    gridTemplateColumns: COLUMNS_ROW,
                    padding: 6,
                  }}
                  title={`${name} – its profile`}
                  type="button"
                >
                  <Thumb
                    cutterKey={row.key}
                    known={known}
                    name={name}
                    size={40}
                  />
                  <span style={{ display: "grid", minWidth: 0 }}>
                    <strong style={ellipsis(INK, 13, 600)}>{name}</strong>
                    <span style={ellipsis(MUTED, 11.5)}>
                      {aboutOf(row, known)}
                    </span>
                    {/* In a narrow card: the numbers on a line of their own. */}
                    <span
                      className="stats-viz__cutter-line"
                      style={{
                        color: TEXT,
                        fontSize: 12,
                        fontVariantNumeric: "tabular-nums",
                        lineHeight: 1.4,
                        paddingTop: 2,
                      }}
                    >
                      <span style={{ whiteSpace: "nowrap" }}>
                        <b style={{ color: INK }}>{fmt(row.opened.size)}</b>{" "}
                        opened ·
                      </span>{" "}
                      <span style={{ whiteSpace: "nowrap" }}>
                        <b style={{ color: INK }}>{fmt(row.downloaded.size)}</b>{" "}
                        downloaded ·
                      </span>{" "}
                      <span style={{ whiteSpace: "nowrap" }}>
                        rate {rate(row)}
                      </span>
                    </span>
                  </span>
                  <span className="stats-viz__cutter-num" style={numStyle}>
                    {fmt(row.opened.size)}
                  </span>
                  <span className="stats-viz__cutter-num" style={numStyle}>
                    {fmt(row.downloaded.size)}
                  </span>
                  <span
                    className="stats-viz__cutter-num"
                    style={{ ...numStyle, color: TEXT }}
                  >
                    {rate(row)}
                  </span>
                </button>
                {/* … the funnel at its end narrows everything down to it. */}
                <button
                  aria-label={
                    filtered
                      ? `Lift the filter ${name}`
                      : `Only visits with ${name}`
                  }
                  aria-pressed={filtered}
                  onClick={() => toggleFilter("cutter", row.key)}
                  style={{
                    alignItems: "center",
                    background: filtered
                      ? "var(--theme-elevation-150)"
                      : "none",
                    border: `1px solid ${LINE}`,
                    borderRadius: 999,
                    color: filtered ? INK : MUTED,
                    cursor: "pointer",
                    display: "inline-flex",
                    height: 30,
                    justifyContent: "center",
                    padding: 0,
                    width: 30,
                  }}
                  title={
                    filtered
                      ? "Lift the filter"
                      : "Only visits with this cutter – in every section"
                  }
                  type="button"
                >
                  <Filter aria-hidden="true" size={14} strokeWidth={2} />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {once.length > 0 && (
        <p style={{ color: MUTED, fontSize: 12, margin: "8px 0 0" }}>
          {fmt(once.length)} own {once.length === 1 ? "drawing" : "drawings"}{" "}
          seen in one visit only – counted, not listed.
        </p>
      )}
    </ChartCard>
  );
};

const COLUMNS = "40px minmax(0, 1fr) 4rem 5rem 3.5rem 32px";
const COLUMNS_ROW = "40px minmax(0, 1fr) 4rem 5rem 3.5rem";

const ellipsis = (color: string, fontSize: number, fontWeight = 400) =>
  ({
    color,
    fontSize,
    fontWeight,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  }) as const;

const numStyle = {
  color: INK,
  fontSize: 13,
  fontVariantNumeric: "tabular-nums",
  textAlign: "right",
} as const;
