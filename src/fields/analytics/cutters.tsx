"use client";

import { Filter } from "lucide-react";
import { useState } from "react";
import type { ORIGINS } from "../../stats/actions";
import { countryName } from "../../stats/country-codes";
import { FUNNEL } from "../../stats/funnel";
import { journeysOf } from "../../stats/journeys";
import { pathLabel } from "../../stats/page-names";
import { tally } from "../../stats/tally";
import { countryFlag } from "../../stats/visit-name";
import { ChartCard, DeviceColumns, InlineCounts } from "./charts";
import {
  type ActionRow,
  inWindow,
  type KnownCutter,
  rangeWindow,
  toggleFilter,
  useAnalytics,
  type ViewRow,
} from "./data";
import { cutterKey, visitKey } from "./filters";
import { Overlay } from "./journey-overlay";
import { fmt, INK, LINE, Loading, MUTED, Note, TEXT } from "./parts";
import { cutterLabel } from "./range";
import { sourceIcon } from "./source-icons";
import { VisitBrowser } from "./visit-browser";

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

type Row = {
  key: string;
  opened: Set<string>;
  downloaded: Set<string>;
  kept: Set<string>;
  shared: Set<string>;
  origins: Map<string, number>;
};

/**
 * Which cutters people open, download, keep and share – someone's own
 * drawings and the short links – by the fingerprint of their shape
 * (stats/fingerprint.ts), never the shape itself. Online cookies (and gallery
 * cards, by their link) by name and picture; a drawing of someone's own as
 * “#a3f2”, those seen just once only counted. Each counts visits, not
 * clicks: opened (by a link, a short link, the jar), downloaded, kept,
 * shared – that very shape. A template downloaded as it is counts as an own
 * drawing; which templates are used, Actions shows. A row opens its
 * profile; the funnel at its end narrows everything down to its visits.
 */
export const AnalyticsCutters = () => {
  const { data, range, focus, filters } = useAnalytics();
  const [opened, setOpened] = useState<string | null>(null);
  if (!data) return <Loading />;

  const w = rangeWindow(range, data.lastDigestAt);
  const inRange = focus
    ? inWindow(focus.from, focus.to)
    : inWindow(w.from, w.open ? Number.POSITIVE_INFINITY : w.to);
  const actions = data.actions.filter(inRange);

  const rows = new Map<string, Row>();
  const at = (key: string) => {
    let row = rows.get(key);
    if (!row) {
      row = {
        key,
        opened: new Set(),
        downloaded: new Set(),
        kept: new Set(),
        shared: new Set(),
        origins: new Map(),
      };
      rows.set(key, row);
    }
    return row;
  };
  for (const action of actions as ActionRow[]) {
    const key = cutterKey(action, data.shortCodes);
    if (!key) continue;
    const row = at(key);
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

  const reach = (row: Row) =>
    new Set([...row.opened, ...row.downloaded, ...row.kept, ...row.shared])
      .size;
  const all = [...rows.values()].sort(
    (a, b) => reach(b) - reach(a) || b.downloaded.size - a.downloaded.size
  );
  // Someone's own drawing seen in one visit only: counted, not listed.
  const once = all.filter(
    (row) => !data.cutters.has(row.key) && reach(row) <= 1
  );
  const listed = all.filter((row) => !once.includes(row));

  const openedRow = opened ? rows.get(opened) : undefined;

  return (
    <div className="stats-viz">
      {all.length === 0 ? (
        <Note>
          No cutters in this range – they are counted since the fingerprint of
          their shape is sent along.
        </Note>
      ) : (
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
                      onClick={() => setOpened(row.key)}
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
                            <b style={{ color: INK }}>
                              {fmt(row.downloaded.size)}
                            </b>{" "}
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
              {fmt(once.length)} own{" "}
              {once.length === 1 ? "drawing" : "drawings"} seen in one visit
              only – counted, not listed.
            </p>
          )}
        </ChartCard>
      )}
      {openedRow && (
        <CutterProfile
          known={data.cutters.get(openedRow.key)}
          onClose={() => setOpened(null)}
          row={openedRow}
          views={data.views}
        />
      )}
    </div>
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

const rate = (row: Row) =>
  row.opened.size
    ? `${Math.round((row.downloaded.size / row.opened.size) * 100)}%`
    : "–";

/** How it was opened, by how many – most first. */
const originsOf = (row: Row) =>
  [...row.origins.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(
      ([origin]) => ORIGIN_LABEL[origin as keyof typeof ORIGIN_LABEL] ?? origin
    );

const aboutOf = (row: Row, known: KnownCutter | undefined) =>
  [
    known?.kind ?? "Own drawing",
    originsOf(row).length ? `opened via ${originsOf(row).join(", ")}` : null,
    row.kept.size ? `kept ${fmt(row.kept.size)}×` : null,
    row.shared.size ? `shared ${fmt(row.shared.size)}×` : null,
  ]
    .filter(Boolean)
    .join(" · ");

/** Its picture – or, without one, “#a3f2” for a drawing, else a letter. */
const Thumb = ({
  cutterKey: key,
  known,
  name,
  size,
}: {
  cutterKey: string;
  known: KnownCutter | undefined;
  name: string;
  size: number;
}) => (
  <span
    style={{
      alignItems: "center",
      background: known?.picture ? "#fffaf2" : "var(--theme-elevation-100)",
      borderRadius: Math.round(size / 5),
      color: MUTED,
      display: "grid",
      flex: "none",
      fontFamily: "ui-monospace, monospace",
      fontSize: Math.max(10, Math.round(size / 4)),
      height: size,
      justifyItems: "center",
      overflow: "hidden",
      width: size,
    }}
  >
    {known?.picture ? (
      <img
        alt=""
        src={known.picture}
        style={{
          height: size - 6,
          objectFit: "contain",
          width: size - 6,
        }}
      />
    ) : /^[0-9a-f]{12}$/.test(key) ? (
      `#${key.slice(0, 4)}`
    ) : (
      name.slice(0, 1).toUpperCase()
    )}
  </span>
);

/**
 * A cutter's profile: its picture large, what was done with it, where its
 * visitors came from (sources, devices, countries) and the visitors
 * themselves – each opens in place.
 */
const CutterProfile = ({
  row,
  known,
  views,
  onClose,
}: {
  row: Row;
  known: KnownCutter | undefined;
  views: ViewRow[];
  onClose: () => void;
}) => {
  const name = known?.name ?? cutterLabel(row.key);
  const visits = new Set([
    ...row.opened,
    ...row.downloaded,
    ...row.kept,
    ...row.shared,
  ]);
  const own = views.filter((view) => visits.has(visitKey(view)));
  const journeys = journeysOf(own, pathLabel);
  const firsts = journeys.map((j) => ({
    source: j.source,
    device: j.device,
    country: j.country,
  }));
  const sources = tally(firsts.map((f) => f.source)).map(([name, value]) => ({
    name,
    value,
    icon: sourceIcon(name),
  }));
  const devices = tally(firsts.map((f) => f.device)).map(([name, value]) => ({
    name,
    value,
  }));
  const countries = tally(
    firsts.map((f) => f.country).filter((c): c is string => Boolean(c))
  ).map(([code, value]) => ({
    name: `${countryFlag(code)} ${countryName(code)}`.trim(),
    value,
  }));
  const facts: [string, string][] = (
    [
      ["Kind", known?.kind ?? "Own drawing"],
      ["Code", known?.code ?? null],
      ["Opened", fmt(row.opened.size)],
      ["Opened via", originsOf(row).join(", ") || null],
      ["Downloaded", fmt(row.downloaded.size)],
      ["Rate", rate(row)],
      ["Kept as cookie", fmt(row.kept.size)],
      ["Shared", fmt(row.shared.size)],
    ] as [string, string | null][]
  ).filter((fact): fact is [string, string] => Boolean(fact[1]));
  const link = {
    color: TEXT,
    border: `1px solid ${LINE}`,
    borderRadius: 999,
    fontSize: 12,
    padding: "3px 12px",
    textDecoration: "none",
  } as const;
  return (
    <Overlay
      aside={
        <>
          {known?.open && (
            <a href={known.open} rel="noreferrer" style={link} target="_blank">
              Open ↗
            </a>
          )}
          {known?.admin && (
            <a href={known.admin} style={link}>
              In the admin →
            </a>
          )}
        </>
      }
      icon={<Thumb cutterKey={row.key} known={known} name={name} size={44} />}
      maxWidth={900}
      onClose={onClose}
      subtitle={[
        known?.kind ?? "Own drawing",
        `${fmt(visits.size)} ${visits.size === 1 ? "visit" : "visits"}`,
      ].join(" · ")}
      title={name}
    >
      <div className="stats-viz__visitor stats-viz__profile">
        <div className="stats-viz__visitor-about">
          {known?.picture && (
            <img
              alt={name}
              src={known.picture}
              style={{
                background: "#fffaf2",
                borderRadius: 12,
                display: "block",
                maxHeight: 260,
                objectFit: "contain",
                width: "100%",
              }}
            />
          )}
          <dl className="stats-viz__facts">
            {facts.map(([label, value]) => (
              <div className="stats-viz__fact" key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <section className="stats-viz__visitor-path">
          <h4 className="stats-viz__eyebrow">Where its visitors came from</h4>
          <InlineCounts entries={sources} />
          <h4 className="stats-viz__eyebrow">Devices</h4>
          <DeviceColumns entries={devices}>
            {(list) => <InlineCounts entries={list} />}
          </DeviceColumns>
          {countries.length > 0 && (
            <>
              <h4 className="stats-viz__eyebrow">Countries</h4>
              <InlineCounts entries={countries} />
            </>
          )}
        </section>
      </div>
      {journeys.length > 0 && (
        <>
          <h4
            className="stats-viz__eyebrow"
            style={{
              borderTop: "1px solid var(--theme-elevation-100)",
              marginTop: 20,
              paddingTop: 16,
            }}
          >
            Visitors · {fmt(journeys.length)}
          </h4>
          <VisitBrowser journeys={journeys} within={name} />
        </>
      )}
    </Overlay>
  );
};

const numStyle = {
  color: INK,
  fontSize: 13,
  fontVariantNumeric: "tabular-nums",
  textAlign: "right",
} as const;
