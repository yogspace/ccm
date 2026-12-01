"use client";

import { LOCALE } from "../../stats/config";
import { fmt, INK, MUTED, TEXT } from "./parts";

const pct = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–";

// ─── When people come: weekday × time of day ─────────────────────────────────

const DAYS = [1, 2, 3, 4, 5, 6, 0];
const BLOCKS = 8;
/** Few to many – one hue, light to dark (dark mode: dark to light). */
const LEVELS = [
  "var(--viz-seq-3)",
  "var(--viz-seq-4)",
  "var(--viz-seq-5)",
  "var(--viz-seq-6)",
];

const weekday = (day: number) =>
  new Date(2026, 10, 29 + day).toLocaleDateString(LOCALE, {
    weekday: "short",
  });
const hours = (block: number) =>
  `${String(block * 3).padStart(2, "0")}–${String(block * 3 + 3).padStart(2, "0")}`;

/**
 * Page views by weekday and three-hour block – when people come. Empty
 * blocks stay pale; the rest in four steps of one hue, a scale below. Each
 * cell says its weekday, block and count when pointed at or focused.
 */
export const WhenHeatmap = ({ times }: { times: number[] }) => {
  const grid = DAYS.map(() => Array<number>(BLOCKS).fill(0));
  for (const t of times) {
    const d = new Date(t);
    grid[DAYS.indexOf(d.getDay())][Math.floor(d.getHours() / 3)] += 1;
  }
  const max = Math.max(1, ...grid.flat());
  const level = (n: number) =>
    n === 0 ? null : LEVELS[Math.min(3, Math.floor((n / max) * 3.999))];
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div
        style={{
          alignItems: "center",
          display: "grid",
          gap: 3,
          gridTemplateColumns: `2.6rem repeat(${BLOCKS}, minmax(0, 1fr))`,
        }}
      >
        <span />
        {Array.from({ length: BLOCKS }, (_, b) => (
          <span
            key={b}
            style={{ color: MUTED, fontSize: 11, textAlign: "center" }}
          >
            {String(b * 3).padStart(2, "0")}
          </span>
        ))}
        {DAYS.map((day, row) => [
          <span key={`d${day}`} style={{ color: MUTED, fontSize: 11 }}>
            {weekday(day)}
          </span>,
          ...grid[row].map((n, b) => {
            const label = `${weekday(day)}, ${hours(b)} h: ${fmt(n)} page views`;
            return (
              <span
                aria-label={label}
                key={`${day}-${b}`}
                role="img"
                style={{
                  background: level(n) ?? "var(--theme-elevation-50)",
                  borderRadius: 4,
                  height: 24,
                }}
                title={label}
              />
            );
          }),
        ])}
      </div>
      <div
        style={{
          alignItems: "center",
          color: MUTED,
          display: "flex",
          flexWrap: "wrap",
          fontSize: 11,
          gap: 4,
        }}
      >
        none
        <i
          style={{
            background: "var(--theme-elevation-50)",
            borderRadius: 3,
            display: "inline-block",
            height: 10,
            width: 18,
          }}
        />
        fewer
        {LEVELS.map((color) => (
          <i
            key={color}
            style={{
              background: color,
              borderRadius: 3,
              display: "inline-block",
              height: 10,
              width: 18,
            }}
          />
        ))}
        more · busiest block {fmt(max)}
      </div>
    </div>
  );
};

// ─── From visit to cutter ─────────────────────────────────────────────────────

export type FunnelStep = { name: string; value: number };

/**
 * Visits on their way – visited, worked on a cutter, kept it, downloaded,
 * shared – as bars from one baseline, each with its share of the step
 * before. Read top to bottom: where people stop.
 */
export const Funnel = ({ steps }: { steps: FunnelStep[] }) => {
  const top = Math.max(1, steps[0]?.value ?? 0);
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {steps.map((step, i) => (
        <div
          key={step.name}
          style={{
            alignItems: "center",
            display: "grid",
            gap: 12,
            gridTemplateColumns: "minmax(0, 9.5rem) minmax(0, 1fr) auto",
          }}
        >
          <span style={{ color: TEXT, fontSize: 13 }}>{step.name}</span>
          <span
            aria-hidden="true"
            style={{
              background: "var(--theme-elevation-50)",
              borderRadius: 6,
              height: 20,
              overflow: "hidden",
            }}
          >
            <span
              style={{
                background: "var(--viz-1)",
                borderRadius: 6,
                display: "block",
                height: "100%",
                minWidth: step.value > 0 ? 3 : 0,
                width: `${(step.value / top) * 100}%`,
              }}
            />
          </span>
          <span
            style={{
              color: INK,
              fontSize: 13,
              fontVariantNumeric: "tabular-nums",
              fontWeight: 600,
              minWidth: "6.5rem",
              textAlign: "right",
            }}
          >
            {fmt(step.value)}{" "}
            {i > 0 && (
              <small style={{ color: MUTED, fontWeight: 500 }}>
                {pct(step.value, steps[i - 1].value)} of prev.
              </small>
            )}
          </span>
        </div>
      ))}
    </div>
  );
};

/** The funnel's steps – which action names make a visit reach each. */
export const FUNNEL = {
  worked: new Set([
    "cutter-opened",
    "drawing-started",
    "template",
    "svg-import",
  ]),
  kept: new Set([
    "cookie-saved",
    "download-3mf",
    "download-stl",
    "card-download-3mf",
    "card-download-stl",
  ]),
  downloaded: new Set([
    "download-3mf",
    "download-stl",
    "card-download-3mf",
    "card-download-stl",
  ]),
  shared: new Set(["share-link", "share-image", "save-image", "card-created"]),
};
