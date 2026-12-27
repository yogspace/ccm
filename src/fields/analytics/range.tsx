"use client";

import { LOCALE } from "../../stats/config";
import { countryName, languageName } from "../../stats/country-codes";
import {
  type AnalyticsData,
  clearFilter,
  clearFilters,
  rangeOptions,
  rangeWindow,
  setRange,
  useAnalytics,
} from "./data";
import { FILTER_LABELS, type FilterKey } from "./filters";
import { INK, LINE, MUTED, TEXT } from "./parts";

/** A filter's value as people read it – a country's name, an account's label. */
export const filterValue = (
  key: FilterKey,
  value: string,
  raw: AnalyticsData | null
) => {
  switch (key) {
    case "country":
      return countryName(value);
    case "language":
      return languageName(value);
    case "login":
      return value === "in" ? "Logged in" : "Not logged in";
    case "account":
      return raw?.accountNames.get(value) ?? value;
    case "cutter":
      return raw?.cutters.get(value)?.name ?? cutterLabel(value);
    default:
      return value;
  }
};

/** An unnamed cutter: “#a3f2” – the first digits of its fingerprint. */
export const cutterLabel = (key: string) =>
  key.startsWith("template:")
    ? "Template"
    : key.startsWith("short:")
      ? `Online cookie ${key.slice(6)}`
      : `Drawing #${key.slice(0, 4)}`;

const stamp = (t: number) =>
  new Date(t).toLocaleString(LOCALE, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * The time range for the whole analytics global – in the sidebar, so it
 * stays in sight while scrolling through the sections. A list rather than a
 * switch: the sidebar is narrow.
 */
export const AnalyticsRange = () => {
  const { data, raw, range, filters } = useAnalytics();
  const active = (
    Object.entries(filters) as [FilterKey, string | undefined][]
  ).filter((entry): entry is [FilterKey, string] => entry[1] !== undefined);
  const lastDigestAt = data?.lastDigestAt ?? null;
  const w = rangeWindow(range, lastDigestAt);

  return (
    <div className="field-type">
      <fieldset
        aria-label="Time range"
        style={{
          border: `1px solid ${LINE}`,
          borderRadius: "var(--style-radius-m)",
          display: "flex",
          flexDirection: "column",
          margin: 0,
          minInlineSize: 0,
          overflow: "hidden",
          padding: 0,
        }}
      >
        {rangeOptions(lastDigestAt).map((option, i) => {
          const on = option.value === range;
          return (
            <button
              aria-pressed={on}
              key={option.value}
              onClick={() => setRange(option.value)}
              style={{
                alignItems: "center",
                background: on ? "var(--theme-elevation-100)" : "transparent",
                border: "none",
                borderTop: i === 0 ? "none" : `1px solid ${LINE}`,
                color: on ? INK : "var(--theme-elevation-700)",
                cursor: "pointer",
                display: "flex",
                fontSize: 13,
                fontWeight: on ? 600 : 400,
                gap: 8,
                justifyContent: "space-between",
                padding: "8px 12px",
                textAlign: "left",
              }}
              type="button"
            >
              {option.label}
              {on && (
                <span
                  aria-hidden="true"
                  style={{ fontSize: 14, fontWeight: 700 }}
                >
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </fieldset>
      <p style={{ color: MUTED, fontSize: 12, margin: "8px 0 0" }}>
        {stamp(w.from)} – {w.open ? "now" : stamp(w.to)}
      </p>
      {/* What every section is narrowed down to – rows clicked in them. */}
      <div style={{ display: "grid", gap: 6, marginTop: 18 }}>
        <span style={{ color: MUTED, fontSize: 12, fontWeight: 600 }}>
          Filters
        </span>
        {active.length === 0 ? (
          <span style={{ color: MUTED, fontSize: 12, lineHeight: 1.45 }}>
            Click a source, device, country, login or cutter in any section to
            narrow everything down to it.
          </span>
        ) : (
          <>
            {active.map(([key, value]) => (
              <span
                key={key}
                style={{
                  alignItems: "center",
                  background: "var(--theme-elevation-100)",
                  borderRadius: 999,
                  color: TEXT,
                  display: "flex",
                  fontSize: 12,
                  gap: 6,
                  justifyContent: "space-between",
                  padding: "3px 4px 3px 10px",
                }}
              >
                <span
                  style={{
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {FILTER_LABELS[key]}:{" "}
                  <strong style={{ color: INK }}>
                    {filterValue(key, value, raw)}
                  </strong>
                </span>
                <button
                  aria-label={`Lift the filter ${FILTER_LABELS[key]}`}
                  onClick={() => clearFilter(key)}
                  style={{
                    background: "none",
                    border: "none",
                    borderRadius: 999,
                    color: MUTED,
                    cursor: "pointer",
                    fontSize: 14,
                    lineHeight: 1,
                    padding: "0 6px",
                  }}
                  type="button"
                >
                  ×
                </button>
              </span>
            ))}
            {active.length > 1 && (
              <button
                onClick={clearFilters}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--theme-success-500)",
                  cursor: "pointer",
                  fontSize: 12,
                  justifySelf: "start",
                  padding: 0,
                }}
                type="button"
              >
                Clear all
              </button>
            )}
            {data && raw && (
              <span style={{ color: MUTED, fontSize: 12 }}>
                {data.views.length.toLocaleString(LOCALE)} of{" "}
                {raw.views.length.toLocaleString(LOCALE)} page views (all days
                kept)
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
};
