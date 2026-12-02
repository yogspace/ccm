"use client";

import { useState } from "react";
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
/** The number on each step – dark on the light ones, light on the dark. */
const INKS = [
  "var(--viz-seq-ink-3)",
  "var(--viz-seq-ink-4)",
  "var(--viz-seq-ink-5)",
  "var(--viz-seq-ink-6)",
];

const weekday = (day: number) =>
  new Date(2026, 10, 29 + day).toLocaleDateString(LOCALE, {
    weekday: "short",
  });
const hours = (block: number) =>
  `${String(block * 3).padStart(2, "0")}–${String(block * 3 + 3).padStart(2, "0")}`;

/**
 * Page views by weekday and three-hour block – when people come. Empty
 * blocks stay pale; the rest in four steps of one hue, a scale below, each
 * with its count in it. A click (or focus) on a block names its weekday and
 * hours below – on the phone, where nothing can be pointed at.
 */
export const WhenHeatmap = ({ times }: { times: number[] }) => {
  const [picked, setPicked] = useState<[number, number] | null>(null);
  const grid = DAYS.map(() => Array<number>(BLOCKS).fill(0));
  for (const t of times) {
    const d = new Date(t);
    grid[DAYS.indexOf(d.getDay())][Math.floor(d.getHours() / 3)] += 1;
  }
  const max = Math.max(1, ...grid.flat());
  const step = (n: number) => Math.min(3, Math.floor((n / max) * 3.999));
  const level = (n: number) => (n === 0 ? null : LEVELS[step(n)]);
  const pickedCount = picked ? grid[picked[0]][picked[1]] : 0;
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
            const on = picked?.[0] === row && picked[1] === b;
            return (
              <button
                aria-label={label}
                aria-pressed={on}
                key={`${day}-${b}`}
                onClick={() => setPicked(on ? null : [row, b])}
                style={{
                  alignItems: "center",
                  background: level(n) ?? "var(--theme-elevation-50)",
                  border: 0,
                  borderRadius: 4,
                  color: n ? INKS[step(n)] : MUTED,
                  cursor: "pointer",
                  display: "flex",
                  font: "inherit",
                  fontSize: 10.5,
                  fontVariantNumeric: "tabular-nums",
                  fontWeight: 600,
                  height: 24,
                  justifyContent: "center",
                  minWidth: 0,
                  outline: on ? `2px solid ${INK}` : undefined,
                  outlineOffset: 1,
                  padding: 0,
                }}
                title={label}
                type="button"
              >
                {n > 0 ? fmt(n) : ""}
              </button>
            );
          }),
        ])}
      </div>
      <div
        aria-live="polite"
        style={{ color: picked ? TEXT : MUTED, fontSize: 12, minHeight: 16 }}
      >
        {picked
          ? `${weekday(DAYS[picked[0]])}, ${hours(picked[1])} h · ${fmt(pickedCount)} page ${pickedCount === 1 ? "view" : "views"} (${Math.round((pickedCount / Math.max(1, times.length)) * 100)}% of all)`
          : "Click a block for its weekday and hours."}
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
