"use client";

import {
  type PropsWithChildren,
  type ReactNode,
  useEffect,
  useRef,
} from "react";
import { LOCALE, TRACKING } from "../../stats/config";
import type { Journey } from "../../stats/journeys";
import { Badge, duration, INK, LINE, MUTED, TEXT } from "./parts";

/**
 * The overlays of the analytics global: a native dialog – Escape and the
 * backdrop close it, focus stays inside. In it one visit from its first
 * page to its last (visit-browser.tsx) or a country's visitors
 * (locations.tsx).
 */

export const Overlay = ({
  title,
  aside,
  onClose,
  maxWidth,
  icon,
  subtitle,
  children,
}: PropsWithChildren<{
  title: string;
  aside?: ReactNode;
  /** Before the title – an avatar, a flag. */
  icon?: ReactNode;
  /** A line below the title. */
  subtitle?: ReactNode;
  onClose: () => void;
  /** Narrower than the default 1280 px – a profile rather than a diagram. */
  maxWidth?: number;
}>) => {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!element.open) element.showModal();
    return () => {
      if (element.open) element.close();
    };
  }, []);
  return (
    <dialog
      aria-label={title}
      className="stats-viz__dialog"
      // React's development mode mounts twice: the first unmount closes the
      // dialog, and its “close” event only arrives once it is open again. So
      // only a dialog that is really closed (Escape) counts.
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      // A click on the backdrop lands on the dialog itself.
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      ref={dialog}
      style={
        maxWidth
          ? { maxWidth: `min(${maxWidth}px, calc(100vw - 32px))` }
          : undefined
      }
    >
      <div className="stats-viz__dialog-body">
        <header
          style={{
            alignItems: "center",
            display: "flex",
            flexWrap: "wrap",
            gap: "10px 12px",
            marginBottom: 20,
          }}
        >
          <span
            style={{
              alignItems: "center",
              display: "flex",
              gap: 14,
              minWidth: 0,
            }}
          >
            {icon}
            <span style={{ display: "grid", gap: 3, minWidth: 0 }}>
              <h3
                style={{ color: INK, fontSize: 20, fontWeight: 600, margin: 0 }}
              >
                {title}
              </h3>
              {subtitle && (
                <span style={{ color: MUTED, fontSize: 13 }}>{subtitle}</span>
              )}
            </span>
          </span>
          {/* Aside and close at the right – the first of them pushes both
              there. */}
          {aside && (
            <span
              style={{
                alignItems: "center",
                color: MUTED,
                display: "inline-flex",
                flexWrap: "wrap",
                fontSize: 12,
                gap: 12,
                marginInlineStart: "auto",
              }}
            >
              {aside}
            </span>
          )}
          {/* Narrow, above the title (custom.scss). */}
          <span
            className="stats-viz__dialog-close"
            style={aside ? undefined : { marginInlineStart: "auto" }}
          >
            <button
              aria-label="Close"
              onClick={onClose}
              style={{
                background: "none",
                border: `1px solid ${LINE}`,
                borderRadius: 999,
                color: TEXT,
                cursor: "pointer",
                font: "inherit",
                fontSize: 12,
                padding: "3px 12px",
              }}
              type="button"
            >
              ✕ Close
            </button>
          </span>
        </header>
        {children}
      </div>
    </dialog>
  );
};

// ─── One visit ───────────────────────────────────────────────────────────────

const clock = (t: number) =>
  new Date(t).toLocaleTimeString(LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
  });

/** Logged in on some of its pages only – logged in or out on the way. */
const partlyLoggedIn = (journey: Journey) =>
  journey.loggedIn > 0 && journey.loggedIn < journey.steps.length;

/**
 * One visit, page by page: numbered steps joined by a line, the page's name
 * (its path below) and the time it was opened on the right. With
 * `TRACKING.timing` also how long it was visible and when it was left.
 * Logged in on some pages only, those pages say so.
 */
export type TimelineEvent = {
  at: number;
  mark: string;
  text: string;
  sub: string | null;
  kept: boolean;
};

export const VisitTimeline = ({
  journey,
  events = [],
}: {
  journey: Journey;
  /** What was done on each page – listed under it, in order. */
  events?: TimelineEvent[];
}) => (
  <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
    {journey.steps.map((step, i) => {
      const last = i === journey.steps.length - 1;
      const next = journey.steps[i + 1]?.at ?? Number.POSITIVE_INFINITY;
      // The first page takes what came before it too (clocks differ a little).
      const here = events.filter(
        (event) => (i === 0 || event.at >= step.at) && event.at < next
      );
      const time =
        TRACKING.timing && step.seconds !== null
          ? [
              `${duration(step.seconds)} visible`,
              step.end ? `left ${clock(step.end)}` : null,
            ]
              .filter(Boolean)
              .join(" · ")
          : null;
      return (
        <li
          key={`${step.at}-${i.toString()}`}
          style={{
            display: "grid",
            gap: "0 14px",
            gridTemplateColumns: "24px minmax(0, 1fr) auto",
            minHeight: last ? undefined : 48,
            position: "relative",
          }}
        >
          {!last && (
            <span
              aria-hidden="true"
              style={{
                background: "var(--theme-elevation-150)",
                bottom: 0,
                left: 11,
                position: "absolute",
                top: 24,
                width: 2,
              }}
            />
          )}
          <span
            aria-hidden="true"
            style={{
              alignItems: "center",
              background: i === 0 ? "var(--viz-1)" : "var(--theme-elevation-0)",
              border: "2px solid var(--viz-1)",
              borderRadius: 999,
              color: i === 0 ? "var(--theme-elevation-0)" : "var(--viz-1)",
              display: "flex",
              fontSize: 11,
              fontWeight: 700,
              height: 24,
              justifyContent: "center",
              position: "relative",
              width: 24,
            }}
          >
            {i + 1}
          </span>
          <span
            style={{
              display: "grid",
              gap: 1,
              minWidth: 0,
              paddingBottom: last ? 0 : 12,
              paddingTop: 2,
            }}
          >
            <strong
              style={{
                alignItems: "center",
                color: INK,
                display: "flex",
                flexWrap: "wrap",
                fontSize: 14,
                fontWeight: 600,
                gap: 8,
              }}
            >
              {step.label}
              {step.account && partlyLoggedIn(journey) && (
                <Badge account title="Opened while logged in to the account">
                  logged in
                </Badge>
              )}
            </strong>
            {step.label !== step.path && (
              <span style={{ color: MUTED, fontSize: 12 }}>{step.path}</span>
            )}
            {time && (
              <span
                style={{
                  color: TEXT,
                  fontSize: 12,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {time}
              </span>
            )}
            {here.length > 0 && (
              <ul
                style={{
                  display: "grid",
                  gap: 6,
                  listStyle: "none",
                  margin: "8px 0 0",
                  padding: 0,
                }}
              >
                {here.map((event, k) => (
                  <li
                    key={`${event.at}-${k.toString()}`}
                    style={{
                      alignItems: "baseline",
                      display: "grid",
                      gap: "0 8px",
                      gridTemplateColumns: "16px minmax(0, 1fr) auto",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        color: event.kept
                          ? "var(--theme-success-500)"
                          : "var(--viz-1)",
                        fontSize: 12,
                        textAlign: "center",
                      }}
                    >
                      {event.mark}
                    </span>
                    <span style={{ display: "grid", minWidth: 0 }}>
                      <span style={{ color: INK, fontSize: 13 }}>
                        {event.text}
                      </span>
                      {event.sub && (
                        <span style={{ color: MUTED, fontSize: 11.5 }}>
                          {event.sub}
                        </span>
                      )}
                    </span>
                    <span
                      style={{
                        color: MUTED,
                        fontSize: 11.5,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {clock(event.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </span>
          <span
            style={{
              color: MUTED,
              fontSize: 12,
              fontVariantNumeric: "tabular-nums",
              paddingTop: 4,
            }}
          >
            {clock(step.at)}
          </span>
        </li>
      );
    })}
  </ol>
);
