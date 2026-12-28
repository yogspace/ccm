"use client";

import { ChevronDown } from "lucide-react";
import {
  type KeyboardEvent,
  type PointerEvent,
  type PropsWithChildren,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { pageParts, partLabel, pathName } from "../../stats/page-names";
import { Badge, fmt, INK, LINE, MUTED, TEXT } from "./parts";

/**
 * The analytics global's charts – plain SVG, colored only through the
 * `.stats-viz` variables (custom.scss), so light and dark mode both fit.
 * Thin marks, hairline grid, values in text colors beside the marks; every
 * chart answers pointer AND keyboard, and has a table to read it without.
 */

// ─── Basics ──────────────────────────────────────────────────────────────────

/** An element's width, followed as it changes. */
export const useWidth = <T extends HTMLElement>() => {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width)
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
};

/** Round axis steps (1, 2, 5, 10 …) up to at least `max`. */
export const axisTicks = (max: number, count = 4) => {
  const raw = Math.max(1, max / count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const n = raw / power;
  const step = Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * power);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks: number[] = [];
  for (let value = 0; value <= top; value += step) ticks.push(value);
  return { top, ticks };
};

type XY = [number, number];

/**
 * A smooth line through points that never swings past them (monotone
 * cubic): between two hours with 3 and 5 views it stays between 3 and 5.
 */
const smooth = (points: XY[]) => {
  const n = points.length;
  if (n === 0) return "";
  if (n < 3) return `M${points.map(([x, y]) => `${x},${y}`).join("L")}`;
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    slopes.push((y1 - y0) / (x1 - x0 || 1));
  }
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === n - 1) return slopes[n - 2];
    const [a, b] = [slopes[i - 1], slopes[i]];
    return a * b <= 0 ? 0 : (a + b) / 2;
  });
  for (let i = 0; i < n - 1; i++) {
    if (slopes[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    const a = tangents[i] / slopes[i];
    const b = tangents[i + 1] / slopes[i];
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      tangents[i] = k * a * slopes[i];
      tangents[i + 1] = k * b * slopes[i];
    }
  }
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const h = (x1 - x0) / 3;
    d += `C${x0 + h},${y0 + h * tangents[i]} ${x1 - h},${y1 - h * tangents[i + 1]} ${x1},${y1}`;
  }
  return d;
};

const pct = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)} %` : "–";

// ─── Card, legend, table ─────────────────────────────────────────────────────

const toggleStyle = {
  background: "none",
  border: `1px solid ${LINE}`,
  borderRadius: 999,
  color: TEXT,
  cursor: "pointer",
  font: "inherit",
  fontSize: 11,
  padding: "2px 10px",
} as const;

/**
 * A chart in a card: its title, what it shows beside it, and a switch to
 * the same numbers as a table – readable without pointing at anything.
 */
export const ChartCard = ({
  title,
  aside,
  table,
  children,
}: PropsWithChildren<{
  title: string;
  aside?: ReactNode;
  /** The same numbers as rows – without it, no switch. */
  table?: { head: string[]; rows: (string | number)[][] };
}>) => {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="stats-viz__card">
      <header
        style={{
          alignItems: "baseline",
          display: "flex",
          flexWrap: "wrap",
          gap: "6px 12px",
          justifyContent: "space-between",
          marginBottom: 10,
        }}
      >
        <h4 style={{ color: INK, fontSize: 14, fontWeight: 600, margin: 0 }}>
          {title}
        </h4>
        <span
          style={{
            alignItems: "center",
            color: MUTED,
            display: "inline-flex",
            flexWrap: "wrap",
            fontSize: 12,
            gap: 10,
          }}
        >
          {aside}
          {table && (
            <button
              aria-pressed={asTable}
              onClick={() => setAsTable((on) => !on)}
              style={toggleStyle}
              type="button"
            >
              {asTable ? "Chart" : "Table"}
            </button>
          )}
        </span>
      </header>
      {asTable && table ? <DataTable {...table} /> : children}
    </section>
  );
};

const DataTable = ({
  head,
  rows,
}: {
  head: string[];
  rows: (string | number)[][];
}) => (
  <div style={{ maxHeight: 320, overflow: "auto" }}>
    <table style={{ borderCollapse: "collapse", fontSize: 12, width: "100%" }}>
      <thead>
        <tr>
          {head.map((cell, i) => (
            <th
              key={cell}
              style={{
                borderBottom: `1px solid ${LINE}`,
                color: MUTED,
                fontWeight: 500,
                padding: "4px 6px",
                textAlign: i === 0 ? "left" : "right",
              }}
            >
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.join("|")}>
            {row.map((cell, i) => (
              <td
                key={`${i}-${cell}`}
                style={{
                  borderBottom: "1px solid var(--theme-elevation-50)",
                  color: i === 0 ? TEXT : INK,
                  fontVariantNumeric: "tabular-nums",
                  padding: "4px 6px",
                  textAlign: i === 0 ? "left" : "right",
                }}
              >
                {typeof cell === "number" ? fmt(cell) : cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** A legend entry: its mark (a dot, or a short line for lines) and name. */
export const Key = ({
  color,
  line = false,
  children,
}: PropsWithChildren<{ color: string; line?: boolean }>) => (
  <span style={{ alignItems: "center", display: "inline-flex", gap: 6 }}>
    <i
      aria-hidden="true"
      style={{
        background: color,
        borderRadius: line ? 1 : "50%",
        display: "inline-block",
        height: line ? 2 : 8,
        width: line ? 14 : 8,
      }}
    />
    {children}
  </span>
);

/**
 * The readout by the pointer: values first, then what they are. Above the
 * point – or, `beside`, next to a cursor line at the plot's top, on
 * whichever side has room.
 */
export const Tip = ({
  x,
  y,
  width,
  beside = false,
  children,
}: PropsWithChildren<{
  x: number;
  y: number;
  width: number;
  beside?: boolean;
}>) => {
  const shift = beside
    ? `translate(${x > width / 2 ? "calc(-100% - 12px)" : "12px"}, 0)`
    : `translate(${x < width * 0.15 ? "0%" : x > width * 0.85 ? "-100%" : "-50%"}, calc(-100% - 10px))`;
  return (
    <div
      role="status"
      style={{
        background: "var(--theme-elevation-900)",
        borderRadius: "var(--style-radius-s)",
        boxShadow: "0 6px 20px -8px rgb(0 0 0 / 0.45)",
        color: "var(--theme-elevation-0)",
        fontSize: 12,
        left: Math.min(Math.max(x, 0), width),
        lineHeight: 1.35,
        padding: "6px 9px",
        pointerEvents: "none",
        position: "absolute",
        top: y,
        transform: shift,
        whiteSpace: "nowrap",
        zIndex: 2,
      }}
    >
      {children}
    </div>
  );
};

// ─── Area chart: a count over time ───────────────────────────────────────────

export type TimePoint = {
  /** Axis label, shown where `tick` is set. */
  label: string;
  /** Long name for the readout and the table. */
  title: string;
  count: number;
  /** The same moment of the period before, if there is one. */
  before?: number;
  /** Still running (this hour, today). */
  partial?: boolean;
  tick?: boolean;
  from: number;
  to: number;
};

const PLOT_H = 170;
const PAD_TOP = 14;
const AXIS_W = 34;
const AXIS_H = 24;

/**
 * A count over time as a soft area under a 2 px line, the period before as
 * a quiet grey line on the same axis. A cursor line follows the pointer to
 * the nearest hour or day and reads out both; a click (or Enter) chooses
 * that hour or day, once more lifts it. The running period ends in a ring.
 */
export const AreaChart = ({
  points,
  unit,
  selectedFrom = null,
  onSelect,
}: {
  points: TimePoint[];
  unit: string;
  selectedFrom?: number | null;
  onSelect?: (point: TimePoint) => void;
}) => {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const n = points.length;
  const hasBefore = points.some((point) => point.before !== undefined);
  const max = Math.max(
    1,
    ...points.map((point) => Math.max(point.count, point.before ?? 0))
  );
  const { top, ticks } = axisTicks(max);
  const plotW = Math.max(0, width - AXIS_W - 6);
  const xOf = (i: number) =>
    AXIS_W + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yOf = (value: number) => PAD_TOP + PLOT_H - (value / top) * PLOT_H;
  const step = n <= 1 ? plotW : plotW / (n - 1);

  const line = points.map((point, i): XY => [xOf(i), yOf(point.count)]);
  const path = smooth(line);
  const area =
    n > 1 ? `${path}L${xOf(n - 1)},${yOf(0)}L${xOf(0)},${yOf(0)}Z` : "";
  const beforePath = hasBefore
    ? smooth(points.map((point, i): XY => [xOf(i), yOf(point.before ?? 0)]))
    : null;
  const selected = points.findIndex((point) => point.from === selectedFrom);

  const indexAt = (clientX: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || n === 0) return null;
    const x = clientX - box.left - AXIS_W;
    return Math.min(n - 1, Math.max(0, Math.round(x / (step || 1))));
  };
  const onPointer = (event: PointerEvent) => setActive(indexAt(event.clientX));
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const from = active ?? (selected >= 0 ? selected : n - 1);
      const next = from + (event.key === "ArrowRight" ? 1 : -1);
      setActive(Math.min(n - 1, Math.max(0, next)));
    } else if (
      (event.key === "Enter" || event.key === " ") &&
      active !== null
    ) {
      event.preventDefault();
      onSelect?.(points[active]);
    }
  };

  const current = active === null ? null : points[active];
  const last = points[n - 1];

  // For the keyboard a slider over the hours or days: arrows move the
  // cursor, Enter chooses.
  const at = active ?? (selected >= 0 ? selected : n - 1);
  return (
    <div
      aria-label={`${unit} over time – arrow keys move the cursor${onSelect ? ", Enter chooses the hour or day" : ""}`}
      aria-valuemax={Math.max(0, n - 1)}
      aria-valuemin={0}
      aria-valuenow={Math.max(0, at)}
      aria-valuetext={
        points[at]
          ? `${points[at].title}: ${fmt(points[at].count)} ${unit}`
          : undefined
      }
      className="stats-viz__focusable"
      onBlur={() => setActive(null)}
      onClick={() =>
        active !== null && onSelect ? onSelect(points[active]) : undefined
      }
      onKeyDown={onKey}
      onPointerLeave={() => setActive(null)}
      onPointerMove={onPointer}
      ref={ref}
      role="slider"
      style={{
        cursor: onSelect ? "pointer" : "default",
        height: PAD_TOP + PLOT_H + AXIS_H,
        position: "relative",
        touchAction: "pan-y",
      }}
      tabIndex={0}
    >
      {width > 0 && (
        <svg
          aria-hidden="true"
          height={PAD_TOP + PLOT_H + AXIS_H}
          style={{ display: "block", overflow: "visible" }}
          width={width}
        >
          {ticks.map((value) => (
            <g key={value}>
              <line
                stroke={
                  value === 0
                    ? "var(--theme-elevation-250)"
                    : "var(--theme-elevation-100)"
                }
                strokeWidth={1}
                x1={AXIS_W}
                x2={width}
                y1={yOf(value)}
                y2={yOf(value)}
              />
              <text
                dominantBaseline="middle"
                fill={MUTED}
                fontSize={11}
                style={{ fontVariantNumeric: "tabular-nums" }}
                textAnchor="end"
                x={AXIS_W - 8}
                y={yOf(value)}
              >
                {fmt(value)}
              </text>
            </g>
          ))}

          {selected >= 0 && (
            <rect
              fill="var(--viz-select)"
              height={PLOT_H}
              rx={4}
              width={Math.max(6, step)}
              x={xOf(selected) - Math.max(6, step) / 2}
              y={PAD_TOP}
            />
          )}

          {beforePath && (
            <path
              d={beforePath}
              fill="none"
              stroke="var(--viz-before)"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={0.7}
              strokeWidth={2}
            />
          )}
          {area && <path d={area} fill="var(--viz-wash)" />}
          <path
            d={path}
            fill="none"
            stroke="var(--viz-1)"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
          />

          {points.map((point, i) =>
            point.tick === false ? null : (
              <text
                fill={MUTED}
                fontSize={11}
                key={`${point.from}`}
                textAnchor={
                  i === 0 && n > 1
                    ? "start"
                    : i === n - 1 && n > 1
                      ? "end"
                      : "middle"
                }
                x={xOf(i)}
                y={PAD_TOP + PLOT_H + 17}
              >
                {point.label}
              </text>
            )
          )}

          {/* The last value: an end dot – a ring while still running. */}
          {last && (
            <circle
              cx={xOf(n - 1)}
              cy={yOf(last.count)}
              fill={last.partial ? "var(--theme-elevation-0)" : "var(--viz-1)"}
              r={4}
              stroke={
                last.partial ? "var(--viz-1)" : "var(--theme-elevation-0)"
              }
              strokeWidth={2}
            />
          )}

          {current && active !== null && (
            <g>
              <line
                stroke="var(--theme-elevation-400)"
                strokeWidth={1}
                x1={xOf(active)}
                x2={xOf(active)}
                y1={PAD_TOP}
                y2={PAD_TOP + PLOT_H}
              />
              {current.before !== undefined && (
                <circle
                  cx={xOf(active)}
                  cy={yOf(current.before)}
                  fill="var(--viz-before)"
                  r={4}
                  stroke="var(--theme-elevation-0)"
                  strokeWidth={2}
                />
              )}
              <circle
                cx={xOf(active)}
                cy={yOf(current.count)}
                fill="var(--viz-1)"
                r={5}
                stroke="var(--theme-elevation-0)"
                strokeWidth={2}
              />
            </g>
          )}
        </svg>
      )}

      {current && active !== null && (
        <Tip beside width={width} x={xOf(active)} y={PAD_TOP}>
          <strong style={{ fontSize: 13 }}>{fmt(current.count)}</strong> {unit}
          {current.partial ? " so far" : ""}
          {current.before !== undefined && (
            <span style={{ display: "block", opacity: 0.75 }}>
              {fmt(current.before)} before
            </span>
          )}
          <span style={{ display: "block", opacity: 0.75 }}>
            {current.title}
          </span>
          {onSelect && (
            <span style={{ display: "block", fontSize: 11, opacity: 0.6 }}>
              {current.from === selectedFrom
                ? "Click: the whole range again"
                : "Click: only this in Visitors & Actions"}
            </span>
          )}
        </Tip>
      )}
    </div>
  );
};

/** The area chart's numbers as table rows. */
export const timeTable = (points: TimePoint[], unit: string) => {
  const before = points.some((point) => point.before !== undefined);
  return {
    head: ["When", unit, ...(before ? ["Before"] : [])],
    rows: points.map((point) => [
      `${point.title}${point.partial ? " (so far)" : ""}`,
      point.count,
      ...(before ? [point.before ?? 0] : []),
    ]),
  };
};

// ─── Sparkline: a figure's course ────────────────────────────────────────────

/**
 * The course behind a figure, small: the range in the accent, the period
 * before as a grey line on the same scale, the last value as a dot.
 */
export const Sparkline = ({
  values,
  before,
}: {
  values: number[];
  /** The same moments of the period before – the grey line. */
  before?: number[] | null;
}) => {
  const [ref, width] = useWidth<HTMLDivElement>();
  const h = 30;
  const n = values.length;
  const max = Math.max(1, ...values, ...(before ?? []));
  const xOf = (i: number) =>
    n <= 1 ? width / 2 : 3 + (i / (n - 1)) * (width - 6);
  const yOf = (v: number) => 4 + (h - 8) * (1 - v / max);
  return (
    <div aria-hidden="true" ref={ref} style={{ height: h, marginTop: 8 }}>
      {width > 0 && n > 1 && (
        <svg
          aria-hidden="true"
          height={h}
          style={{ display: "block", overflow: "visible" }}
          width={width}
        >
          {before && before.length === n && (
            <path
              d={smooth(before.map((v, i): XY => [xOf(i), yOf(v)]))}
              fill="none"
              stroke="var(--viz-before)"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
            />
          )}
          <path
            d={smooth(values.map((v, i): XY => [xOf(i), yOf(v)]))}
            fill="none"
            stroke="var(--viz-1)"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
          />
          <circle
            cx={xOf(n - 1)}
            cy={yOf(values[n - 1])}
            fill="var(--viz-1)"
            r={3}
            stroke="var(--theme-elevation-50)"
            strokeWidth={1.5}
          />
        </svg>
      )}
    </div>
  );
};

/** A share of a whole as a thin track – for “63 of 223 views”. */
export const Meter = ({ part, whole }: { part: number; whole: number }) => (
  <div
    aria-hidden="true"
    style={{
      background: "var(--theme-elevation-100)",
      borderRadius: 999,
      height: 6,
      marginTop: 12,
      overflow: "hidden",
    }}
  >
    <div
      style={{
        background: "var(--theme-elevation-300)",
        borderRadius: 999,
        height: "100%",
        width: `${whole > 0 ? Math.max(2, (part / whole) * 100) : 0}%`,
      }}
    />
  </div>
);

// ─── Ring: a whole in a few parts ────────────────────────────────────────────

/** A legend line's number and share. */
const RingNumbers = ({ value, total }: { value: number; total: number }) => (
  <>
    <strong style={{ color: INK, fontVariantNumeric: "tabular-nums" }}>
      {fmt(value)}
    </strong>
    <span
      style={{
        color: MUTED,
        fontSize: 12,
        fontVariantNumeric: "tabular-nums",
        minWidth: 40,
        textAlign: "right",
      }}
    >
      {pct(value, total)}
    </span>
  </>
);

/** A name folded into “Other” – `name` null where none was known. */
export type SlicePart = { name: string | null; value: number };

export type Slice = {
  name: string;
  value: number;
  color: string;
  /** What “Other” holds, most first – shown on a click. */
  parts?: SlicePart[];
};

/** The values not given a part of their own, counted – most first, unknown last. */
const foldedParts = (values: (string | null)[]): SlicePart[] => {
  const counts = new Map<string | null, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts]
    .map(([name, value]) => ({ name, value }))
    .sort(
      (a, b) =>
        Number(a.name === null) - Number(b.name === null) || b.value - a.value
    );
};

/** “Unknown” for a part without a name. */
const partName = (part: SlicePart) => part.name ?? "Unknown";

/** A ring's slices as table rows – with what “Other” holds below it. */
export const sliceRows = (slices: Slice[]) =>
  slices.flatMap((slice) => [
    [slice.name, slice.value],
    ...(slice.parts ?? []).map((part) => [
      `${slice.name}: ${partName(part)}`,
      part.value,
    ]),
  ]);

/**
 * A whole in a few parts – the device classes, or the pages in their
 * languages – as a ring with the total in the middle (the part's own, while
 * pointed at), and a legend with every number and share beside it. “Other”
 * opens on a click (in the legend or the ring) and lists what it holds;
 * with `onPick` those filter too, all but the unknown.
 */
export const Ring = ({
  slices,
  unit,
  onPick,
  picked = null,
  ranked = false,
}: {
  slices: Slice[];
  unit: string;
  /** Makes every part a filter (data.ts `toggleFilter`). */
  onPick?: (slice: Slice) => void;
  /** The part filtered by – marked. */
  picked?: string | null;
  /**
   * The legend most first (“Other” last) – the ring keeps its fixed order,
   * which its colors rely on.
   */
  ranked?: boolean;
}) => {
  const [active, setActive] = useState<number | null>(null);
  // The part of “Other” pointed at – its number in the middle.
  const [activePart, setActivePart] = useState<SlicePart | null>(null);
  // Open from the start where the filter is one of the folded names.
  const [open, setOpen] = useState(() =>
    slices.some((slice) => slice.parts?.some((part) => part.name === picked))
  );
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const size = 132;
  const stroke = 16;
  // Room for the hovered part, which grows by 4 px.
  const r = (size - stroke - 4) / 2;
  const c = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2.5 : 0;
  let at = 0;
  const arcs = slices.map((slice) => {
    const length = total > 0 ? (slice.value / total) * c : 0;
    const arc = { ...slice, start: at, length };
    at += length;
    return arc;
  });
  const shown = activePart
    ? { name: partName(activePart), value: activePart.value }
    : active === null
      ? null
      : slices[active];
  // A click on a part: “Other” opens or closes, the rest filter.
  const choose = (slice: Slice) =>
    slice.parts?.length ? setOpen(!open) : onPick?.(slice);
  const clickable = (slice: Slice) => Boolean(slice.parts?.length || onPick);
  const legend = ranked
    ? [...slices].sort(
        (a, b) =>
          Number(a.name === "Other") - Number(b.name === "Other") ||
          b.value - a.value
      )
    : slices;

  return (
    <div
      style={{
        alignItems: "center",
        display: "flex",
        flexWrap: "wrap",
        gap: "12px 24px",
      }}
    >
      <div style={{ height: size, position: "relative", width: size }}>
        <svg
          aria-hidden="true"
          height={size}
          style={{ transform: "rotate(-90deg)" }}
          width={size}
        >
          {total === 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              fill="none"
              r={r}
              stroke="var(--theme-elevation-100)"
              strokeWidth={stroke}
            />
          )}
          {arcs.map((arc, i) =>
            arc.length <= 0 ? null : (
              // biome-ignore lint/a11y/noStaticElementInteractions: a shortcut – the legend's buttons do the same by keyboard
              <circle
                cx={size / 2}
                cy={size / 2}
                fill="none"
                key={arc.name}
                onClick={clickable(arc) ? () => choose(arc) : undefined}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                opacity={active === null || active === i ? 1 : 0.35}
                r={r}
                stroke={arc.color}
                strokeDasharray={`${Math.max(0.5, arc.length - gap)} ${c}`}
                strokeDashoffset={-arc.start}
                strokeWidth={active === i ? stroke + 4 : stroke}
                style={{
                  cursor: clickable(arc) ? "pointer" : "default",
                  transition: "opacity 120ms ease, stroke-width 120ms ease",
                }}
              />
            )
          )}
        </svg>
        <div
          style={{
            alignItems: "center",
            display: "flex",
            flexDirection: "column",
            inset: 0,
            justifyContent: "center",
            pointerEvents: "none",
            position: "absolute",
          }}
        >
          <strong style={{ color: INK, fontSize: 22, lineHeight: 1.1 }}>
            {fmt(shown ? shown.value : total)}
          </strong>
          <span style={{ color: MUTED, fontSize: 11 }}>
            {shown ? shown.name : unit}
          </span>
        </div>
      </div>
      <ul
        style={{
          display: "grid",
          flex: "1 1 160px",
          gap: 4,
          listStyle: "none",
          margin: 0,
          padding: 0,
        }}
      >
        {legend.map((slice) => {
          // The part's place in the ring – what pointing at it lights up.
          const i = slices.indexOf(slice);
          const folds = Boolean(slice.parts?.length);
          return (
            <li key={slice.name}>
              <button
                aria-expanded={folds ? open : undefined}
                aria-pressed={
                  onPick && !folds ? picked === slice.name : undefined
                }
                className="stats-viz__ring-key"
                data-active={active === i || undefined}
                data-picked={picked === slice.name || undefined}
                onBlur={() => setActive(null)}
                onClick={clickable(slice) ? () => choose(slice) : undefined}
                onFocus={() => setActive(i)}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                style={{ cursor: clickable(slice) ? "pointer" : "default" }}
                title={
                  folds
                    ? open
                      ? `Hide what “${slice.name}” holds`
                      : `Show what “${slice.name}” holds`
                    : undefined
                }
                type="button"
              >
                <Key color={slice.color}>
                  {slice.name}
                  {folds && (
                    <ChevronDown
                      aria-hidden="true"
                      className="stats-viz__ring-chevron"
                      size={14}
                      strokeWidth={2}
                    />
                  )}
                </Key>
                <span style={{ flex: 1 }} />
                <RingNumbers total={total} value={slice.value} />
              </button>
              {folds && open && (
                <ul className="stats-viz__ring-parts">
                  {slice.parts?.map((part) => {
                    const name = partName(part);
                    const point = (on: boolean) => {
                      setActive(on ? i : null);
                      setActivePart(on ? part : null);
                    };
                    // Not a filter where there is nothing to filter by (no
                    // name) or the ring does not filter at all – still a
                    // button, so its number shows in the middle by keyboard.
                    const pickable = Boolean(onPick && part.name);
                    return (
                      <li key={name}>
                        <button
                          aria-pressed={
                            pickable ? picked === part.name : undefined
                          }
                          className="stats-viz__ring-key"
                          data-picked={
                            (pickable && picked === part.name) || undefined
                          }
                          onBlur={() => point(false)}
                          onClick={
                            pickable
                              ? () =>
                                  onPick?.({
                                    name: part.name ?? name,
                                    value: part.value,
                                    color: slice.color,
                                  })
                              : undefined
                          }
                          onFocus={() => point(true)}
                          onPointerEnter={() => point(true)}
                          onPointerLeave={() => point(false)}
                          style={{ cursor: pickable ? "pointer" : "default" }}
                          title={pickable ? `Only ${name}` : undefined}
                          type="button"
                        >
                          <span className="stats-viz__ring-part-name">
                            {name}
                          </span>
                          <span style={{ flex: 1 }} />
                          <RingNumbers total={total} value={part.value} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/** The four device classes – their colors stay put, whatever is filtered. */
const CLASS_COLORS: Record<string, string> = {
  desktop: "var(--viz-1)",
  mobile: "var(--viz-2)",
  tablet: "var(--viz-3)",
};

/**
 * Counts by device class as ring slices – desktop, mobile, tablet in fixed
 * colors, anything else folded into “Other”.
 */
export const deviceSlices = (
  classes: (string | null | undefined)[]
): Slice[] => {
  const counts = new Map<string, number>();
  const folded: (string | null)[] = [];
  for (const value of classes) {
    const key = value && value in CLASS_COLORS ? value : "Other";
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (key === "Other") folded.push(value || null);
  }
  return [...Object.keys(CLASS_COLORS), "Other"]
    .filter((name) => counts.has(name))
    .map((name) => ({
      name,
      value: counts.get(name) ?? 0,
      color: CLASS_COLORS[name] ?? "var(--viz-other)",
      ...(name === "Other" && { parts: foldedParts(folded) }),
    }));
};

/**
 * Parts in fixed hues and a fixed order around the ring, the rest as
 * “Other” last. The order is part of the colors: neighbors around the ring
 * stay apart for every kind of color vision (dataviz validator, light and
 * dark) – the orange and the yellow, alike in some eyes, never touch, nor
 * the green and the grey of “Other”. Hence four named parts, not more.
 */
const fixedSlices = (
  names: (string | null | undefined)[],
  order: readonly string[]
): Slice[] => {
  const counts = new Map<string, number>();
  const folded: (string | null)[] = [];
  for (const value of names) {
    const key = value && order.includes(value) ? value : "Other";
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (key === "Other") folded.push(value || null);
  }
  return [...order, "Other"]
    .filter((name) => counts.has(name))
    .map((name) => {
      const slot = order.indexOf(name);
      return {
        name,
        value: counts.get(name) ?? 0,
        color: slot < 0 ? "var(--viz-other)" : `var(--viz-${slot + 1})`,
        ...(slot < 0 && { parts: foldedParts(folded) }),
      };
    });
};

/**
 * Systems: Windows and macOS (the desktop's) in hues that read apart even
 * without the phones', likewise iOS and Android without the desktop's.
 */
const SYSTEMS = ["Windows", "iOS", "Android", "macOS"] as const;

/** Page views by system, without versions (`osFamily`). */
export const systemSlices = (systems: (string | null | undefined)[]) =>
  fixedSlices(systems, SYSTEMS);

const BROWSERS = ["Chrome", "Safari", "Firefox", "Edge"] as const;

/** Page views by browser, without versions (`browserName`). */
export const browserSlices = (browsers: (string | null | undefined)[]) =>
  fixedSlices(browsers, BROWSERS);

/** Each page in its hue – German in the first shade, English in the second. */
const PAGE_COLORS: Record<string, [string, string]> = {
  Editor: ["var(--viz-1)", "var(--viz-1-alt)"],
  Card: ["var(--viz-2)", "var(--viz-2-alt)"],
};

/**
 * Page views as ring slices – a slice per page and language (stats/page-names.ts
 * `pageParts`), in fixed colors; paths of no page folded into “Other”, which
 * lists them.
 */
export const pageSlices = (paths: (string | null | undefined)[]): Slice[] =>
  pageParts(paths).map((part) => ({
    name: partLabel(part, "Other"),
    value: part.count,
    color:
      (part.page && PAGE_COLORS[part.page]?.[part.locale === "en" ? 1 : 0]) ||
      "var(--viz-other)",
    ...(!part.page && {
      parts: foldedParts(
        paths
          .filter((path) => !path || !pathName(path))
          .map((path) => path || null)
      ),
    }),
  }));

// ─── Bars: a ranking, optionally against before ──────────────────────────────

/** A ranking's bars, quiet – the accent is for the row filtered by. */
const QUIET = "var(--theme-elevation-300)";

export type BarEntry = {
  name: string;
  value: number;
  /** The same in the period before – a grey tick on the bar's track. */
  before?: number;
  /** Full name for the tooltip. */
  title?: string;
  /** What `onPick` gets back – e.g. the country code behind “Germany”. */
  key?: string;
  /** A small mark after the name (parts.tsx `Badge`, dashed). */
  tag?: string;
  /** A mark before the name – a source's logo, say. */
  icon?: ReactNode;
};

const ARROWS = { up: "▲", down: "▼", same: "=" } as const;

/**
 * A ranking as thin bars from one baseline, the number at the tip. With
 * `before`, a grey tick marks the period before on the same scale, and the
 * change stands as a number with an arrow – readable without color.
 * Collapsed: the first `limit`.
 */
export const BarList = ({
  entries,
  limit = 8,
  color = QUIET,
  max: scale,
  legend = true,
  format = fmt,
  onPick,
  picked = null,
  bars,
}: {
  entries: BarEntry[];
  /** How a value reads – a count by default. */
  format?: (value: number) => string;
  limit?: number;
  color?: string;
  /** A scale shared with other lists – else this list's largest value. */
  max?: number;
  /** The “before” key below – off where the card shows it once. */
  legend?: boolean;
  /** Makes every row a button – a filter (data.ts `toggleFilter`). */
  onPick?: (entry: BarEntry) => void;
  /** The row filtered by (its `key`, else its name) – marked. */
  picked?: string | null;
  /**
   * Bars, or just the number and its share – by default bars only for a
   * ranking of more than three rows: fewer read faster as numbers.
   */
  bars?: boolean;
}) => {
  const [expanded, setExpanded] = useState(false);
  const total = entries.reduce((sum, entry) => sum + entry.value, 0);
  const withBars = bars ?? entries.length > 3;
  if (!entries.length) {
    return (
      <p style={{ color: MUTED, fontSize: 13, margin: 0 }}>Nothing yet.</p>
    );
  }
  const shown = expanded ? entries : entries.slice(0, limit);
  const max =
    scale ??
    Math.max(
      1,
      ...entries.map((entry) => Math.max(entry.value, entry.before ?? 0))
    );
  const withBefore =
    legend && entries.some((entry) => entry.before !== undefined);

  return (
    <>
      <ul
        style={{
          display: "grid",
          // Without bars the rows stand on hairlines instead.
          gap: withBars ? 10 : 0,
          // As wide as the card, not as the longest name with its tag: the
          // name is cut off (…) instead of the bars running out of the card.
          gridTemplateColumns: "minmax(0, 1fr)",
          listStyle: "none",
          margin: 0,
          padding: 0,
        }}
      >
        {shown.map((entry) => {
          const change =
            entry.before === undefined
              ? null
              : entry.value > entry.before
                ? "up"
                : entry.value < entry.before
                  ? "down"
                  : "same";
          const diff =
            entry.before === undefined ? 0 : entry.value - entry.before;
          return (
            <li
              key={entry.name}
              style={
                withBars
                  ? undefined
                  : {
                      borderBottom: "1px solid var(--theme-elevation-100)",
                      padding: "7px 0 3px",
                    }
              }
              title={
                entry.before === undefined
                  ? `${entry.title ?? entry.name}: ${format(entry.value)}`
                  : `${entry.title ?? entry.name}: ${format(entry.value)} (before: ${format(entry.before)})`
              }
            >
              <Pickable
                onPick={onPick ? () => onPick(entry) : undefined}
                pressed={
                  picked !== null && (entry.key ?? entry.name) === picked
                }
              >
                <div
                  style={{
                    alignItems: "baseline",
                    display: "flex",
                    fontSize: 13,
                    gap: 8,
                    marginBottom: 4,
                  }}
                >
                  {entry.icon && (
                    <span
                      style={{
                        alignSelf: "center",
                        color: TEXT,
                        display: "inline-flex",
                      }}
                    >
                      {entry.icon}
                    </span>
                  )}
                  <span
                    style={{
                      color: TEXT,
                      flex: 1,
                      minWidth: 0,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {entry.name}
                  </span>
                  {entry.tag && <Badge>{entry.tag}</Badge>}
                  {change && (
                    <span
                      style={{
                        color: MUTED,
                        fontSize: 11,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{ fontSize: 8, marginRight: 3 }}
                      >
                        {ARROWS[change]}
                      </span>
                      {change === "same"
                        ? "same as before"
                        : `${diff > 0 ? "+" : "−"}${format(Math.abs(diff))}`}
                    </span>
                  )}
                  <strong
                    style={{
                      color: INK,
                      fontVariantNumeric: "tabular-nums",
                      minWidth: 28,
                      textAlign: "right",
                    }}
                  >
                    {format(entry.value)}
                  </strong>
                  {!withBars && (
                    <span
                      style={{
                        color: MUTED,
                        fontSize: 12,
                        fontVariantNumeric: "tabular-nums",
                        minWidth: 36,
                        textAlign: "right",
                      }}
                    >
                      {total > 0
                        ? `${Math.round((entry.value / total) * 100)}%`
                        : "–"}
                    </span>
                  )}
                </div>
                {withBars && (
                  <div
                    aria-hidden="true"
                    style={{
                      background: "var(--theme-elevation-50)",
                      borderRadius: "0 3px 3px 0",
                      height: 5,
                      position: "relative",
                    }}
                  >
                    <div
                      style={{
                        // Quiet grey – the row filtered by in the accent.
                        background:
                          picked !== null &&
                          (entry.key ?? entry.name) === picked
                            ? "var(--viz-1)"
                            : color,
                        borderRadius: "0 3px 3px 0",
                        height: "100%",
                        minWidth: entry.value > 0 ? 3 : 0,
                        width: `${(entry.value / max) * 100}%`,
                      }}
                    />
                    {entry.before !== undefined && (
                      <div
                        style={{
                          background: "var(--viz-before)",
                          borderRadius: 1,
                          boxShadow: "0 0 0 1.5px var(--theme-elevation-0)",
                          height: 13,
                          left: `calc(${(entry.before / max) * 100}% - 1px)`,
                          position: "absolute",
                          top: -4,
                          width: 2,
                        }}
                      />
                    )}
                  </div>
                )}
              </Pickable>
            </li>
          );
        })}
      </ul>
      {(entries.length > limit || withBefore) && (
        <div
          style={{
            alignItems: "center",
            color: MUTED,
            display: "flex",
            flexWrap: "wrap",
            fontSize: 12,
            gap: 12,
            justifyContent: "space-between",
            marginTop: 12,
          }}
        >
          {withBefore ? (
            <Key color="var(--viz-before)" line>
              before
            </Key>
          ) : (
            <span />
          )}
          {entries.length > limit && (
            <button
              onClick={() => setExpanded((on) => !on)}
              style={toggleStyle}
              type="button"
            >
              {expanded ? "Show less" : `Show all (${entries.length})`}
            </button>
          )}
        </div>
      )}
    </>
  );
};

/** A bar row as a button where it can be picked – else just its content. */
const Pickable = ({
  onPick,
  pressed = false,
  children,
}: PropsWithChildren<{ onPick?: () => void; pressed?: boolean }>) =>
  onPick ? (
    <button
      aria-pressed={pressed}
      className="stats-viz__pick"
      onClick={onPick}
      title={pressed ? "Click again to lift the filter" : undefined}
      type="button"
    >
      {children}
    </button>
  ) : (
    children
  );

/**
 * Counts in a line – “Google 2 · Ecosia 2 · Pinterest 1”, with logos or
 * flags where the entries have them: in a profile the numbers are small,
 * bars would say nothing more.
 */
export const InlineCounts = ({
  entries,
  limit = 8,
}: {
  entries: BarEntry[];
  limit?: number;
}) =>
  entries.length === 0 ? (
    <p style={{ color: MUTED, fontSize: 13, margin: 0 }}>—</p>
  ) : (
    <p
      style={{
        color: TEXT,
        display: "flex",
        flexWrap: "wrap",
        fontSize: 13,
        gap: "6px 16px",
        margin: 0,
      }}
    >
      {entries.slice(0, limit).map((entry) => (
        <span
          key={entry.key ?? entry.name}
          style={{ alignItems: "center", display: "inline-flex", gap: 6 }}
          title={entry.title ?? entry.name}
        >
          {entry.icon}
          {entry.name}
          <strong style={{ color: INK, fontVariantNumeric: "tabular-nums" }}>
            {fmt(entry.value)}
          </strong>
          {entry.tag && (
            <span style={{ color: MUTED, fontSize: 12 }}>{entry.tag}</span>
          )}
        </span>
      ))}
      {entries.length > limit && (
        <span style={{ color: MUTED }}>
          +{fmt(entries.length - limit)} more
        </span>
      )}
    </p>
  );

/**
 * Device profiles in two columns – mobile (tablets with them) and desktop –
 * the class left out of each name (“iOS 18 · Safari”); `key` keeps the
 * whole profile, for filters. One scale for both, so the bars compare.
 */
export const DeviceColumns = ({
  entries,
  children,
}: {
  /** Named by the whole profile – “mobile · iOS 18 · Safari”. */
  entries: BarEntry[];
  children: (entries: BarEntry[], max: number) => ReactNode;
}) => {
  const strip = (entry: BarEntry): BarEntry => {
    const [kind, ...rest] = entry.name.split(" · ");
    return {
      ...entry,
      key: entry.key ?? entry.name,
      name: rest.join(" · ") || kind,
    };
  };
  const mobile = entries.filter((e) => /^(mobile|tablet)\b/.test(e.name));
  const desktop = entries.filter((e) => !mobile.includes(e));
  const max = Math.max(1, ...entries.map((entry) => entry.value));
  const column = (title: string, list: BarEntry[]) => (
    <div
      style={{ alignContent: "start", display: "grid", gap: 8, minWidth: 0 }}
    >
      <span style={{ color: MUTED, fontSize: 12, fontWeight: 600 }}>
        {title}{" "}
        <span style={{ fontWeight: 400 }}>
          {fmt(list.reduce((sum, entry) => sum + entry.value, 0))}
        </span>
      </span>
      {list.length > 0 ? (
        children(list.map(strip), max)
      ) : (
        <span style={{ color: MUTED, fontSize: 13 }}>—</span>
      )}
    </div>
  );
  return (
    <div
      style={{
        display: "grid",
        gap: "16px 28px",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(15rem, 100%), 1fr))",
      }}
    >
      {column("Mobile", mobile)}
      {column("Desktop", desktop)}
    </div>
  );
};

/** A ranking's numbers as table rows. */
export const barTable = (entries: BarEntry[], what: string) => {
  const before = entries.some((entry) => entry.before !== undefined);
  return {
    head: [what, "Count", ...(before ? ["Before"] : [])],
    rows: entries.map((entry) => [
      entry.title ?? entry.name,
      entry.value,
      ...(before ? [entry.before ?? 0] : []),
    ]),
  };
};

// ─── Timeline: when accounts go ──────────────────────────────────────────────

export type Fate = {
  /** Days left – null: kept forever. */
  days: number | null;
  /** Cookies online. */
  cookies: number;
};

type Status = "critical" | "warning" | "good";

const STATUS: Record<Status, { color: string; label: string }> = {
  critical: { color: "var(--viz-critical)", label: "within 7 days" },
  warning: { color: "var(--viz-warning)", label: "within 30 days" },
  good: { color: "var(--viz-good)", label: "later" },
};

export const statusOf = (days: number | null): Status =>
  days === null
    ? "good"
    : days < 7
      ? "critical"
      : days < 30
        ? "warning"
        : "good";

const R = 5;

/**
 * Every account as a dot on the days it has left – 0 at the left, the end
 * of the idle time at the right, kept ones apart in “never”. Red within a
 * week, yellow within a month, green later; the legend says it in words
 * and counts. Dots on the same days stack up. Nothing tells one account
 * from another: a dot is days and cookies, no more.
 */
export const EndTimeline = ({
  fates,
  horizon,
  marks,
}: {
  fates: Fate[];
  /** The longest time an account can have left (days). */
  horizon: number;
  /** Days marked on the axis besides 0 and the horizon. */
  marks: number[];
}) => {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const keptW = 64;
  const plotL = 8;
  const plotR = Math.max(plotL + 40, width - keptW - 16);
  const xOf = (fate: Fate) =>
    fate.days === null
      ? plotR + 16 + keptW / 2
      : plotL + (Math.min(fate.days, horizon) / horizon) * (plotR - plotL);

  // Stacked where they would touch: each dot one level up from its
  // neighbours within a dot's width.
  const order = fates
    .map((fate, i) => ({ fate, i, x: xOf(fate) }))
    .sort((a, b) => a.x - b.x);
  const level = new Map<number, number>();
  const placed: { x: number; level: number }[] = [];
  for (const { i, x } of order) {
    let l = 0;
    while (placed.some((p) => p.level === l && Math.abs(p.x - x) < R * 2 + 2))
      l++;
    placed.push({ x, level: l });
    level.set(i, l);
  }
  const levels = Math.max(1, ...[...level.values()].map((l) => l + 1));
  const base = 12 + levels * (R * 2 + 2);
  const height = base + 30;
  const yOf = (i: number) => base - R - (level.get(i) ?? 0) * (R * 2 + 2);

  const counts = { critical: 0, warning: 0, good: 0 } as Record<Status, number>;
  let kept = 0;
  for (const fate of fates) {
    if (fate.days === null) kept++;
    else counts[statusOf(fate.days)]++;
  }
  const current = active === null ? null : fates[active];

  return (
    <>
      <div ref={ref} style={{ height, position: "relative" }}>
        {width > 0 && (
          <svg
            aria-label={`${fates.length} accounts by the days they have left`}
            height={height}
            role="img"
            style={{ display: "block", overflow: "visible" }}
            width={width}
          >
            {/* The status zones behind the dots: red the last week, yellow
                the last month. */}
            {[
              { from: 0, to: 7, color: "var(--viz-critical)" },
              { from: 7, to: 30, color: "var(--viz-warning)" },
            ].map((zone) => (
              <rect
                fill={zone.color}
                fillOpacity={0.1}
                height={base - 8}
                key={zone.from}
                rx={3}
                width={((zone.to - zone.from) / horizon) * (plotR - plotL)}
                x={plotL + (zone.from / horizon) * (plotR - plotL)}
                y={8}
              />
            ))}
            <line
              stroke="var(--theme-elevation-250)"
              x1={plotL}
              x2={plotR}
              y1={base}
              y2={base}
            />
            {[0, ...marks, horizon].map((day) => {
              const x = plotL + (day / horizon) * (plotR - plotL);
              // A label too close to “now” would run into it – the zone
              // and the legend say it then.
              const labelled = day === 0 || x - plotL > 30;
              return (
                <g key={day}>
                  <line
                    stroke="var(--theme-elevation-100)"
                    x1={x}
                    x2={x}
                    y1={8}
                    y2={base + 4}
                  />
                  <text
                    fill={MUTED}
                    fontSize={11}
                    textAnchor={
                      day === 0 ? "start" : day === horizon ? "end" : "middle"
                    }
                    x={x}
                    y={base + 18}
                  >
                    {day === 0 ? "now" : labelled ? `${day} d` : ""}
                  </text>
                </g>
              );
            })}
            <line
              stroke="var(--theme-elevation-250)"
              x1={plotR + 16}
              x2={plotR + 16 + keptW}
              y1={base}
              y2={base}
            />
            <text
              fill={MUTED}
              fontSize={11}
              textAnchor="middle"
              x={plotR + 16 + keptW / 2}
              y={base + 18}
            >
              never
            </text>
            {fates.map((fate, i) => (
              <circle
                cx={xOf(fate)}
                cy={yOf(i)}
                fill={STATUS[statusOf(fate.days)].color}
                key={i}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                r={active === i ? R + 1.5 : R}
                stroke="var(--theme-elevation-0)"
                strokeWidth={2}
              />
            ))}
          </svg>
        )}
        {current && active !== null && (
          <Tip width={width} x={xOf(current)} y={yOf(active) - R}>
            <strong style={{ fontSize: 13 }}>
              {current.days === null
                ? "never"
                : current.days === 0
                  ? "today"
                  : `in ${fmt(current.days)} days`}
            </strong>
            <span style={{ display: "block", opacity: 0.75 }}>
              {current.days === null
                ? "kept forever"
                : current.cookies > 0
                  ? `${fmt(current.cookies)} ${current.cookies === 1 ? "cookie" : "cookies"} online`
                  : "nothing online"}
            </span>
          </Tip>
        )}
      </div>
      <div
        style={{
          color: TEXT,
          display: "flex",
          flexWrap: "wrap",
          fontSize: 12,
          gap: "6px 16px",
          marginTop: 6,
        }}
      >
        {(Object.keys(STATUS) as Status[]).map((status) => (
          <Key color={STATUS[status].color} key={status}>
            <strong style={{ color: INK }}>{fmt(counts[status])}</strong>{" "}
            {STATUS[status].label}
          </Key>
        ))}
        <Key color="var(--viz-good)">
          <strong style={{ color: INK }}>{fmt(kept)}</strong> kept forever
        </Key>
      </div>
    </>
  );
};
