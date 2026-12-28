"use client";

import { ChevronLeft, X } from "lucide-react";
import {
  type CSSProperties,
  type PropsWithChildren,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { LOCALE, TRACKING } from "../../stats/config";
import type { Journey } from "../../stats/journeys";
import { Badge, duration, INK, MUTED, TEXT } from "./parts";
import { usePile } from "./profile-nav";

/**
 * The overlays of the analytics global: a native dialog – Escape and the
 * backdrop close it, focus stays inside, the page behind stands still
 * (custom.scss). A profile each: a cutter, a visit, an account – one opened
 * from inside another takes its place, with a way back (profile-nav.tsx).
 *
 * At the top a bar that stays while the profile scrolls: the way back on the
 * left, closing on the right – and, once the head has scrolled away, the
 * name between them. On the phone a sheet from the bottom.
 */
export const Overlay = ({
  title,
  aside,
  onClose,
  maxWidth = 1280,
  icon,
  subtitle,
  children,
}: PropsWithChildren<{
  title: string;
  /** Links and marks below the title – “Open ↗”, “In the admin →”. */
  aside?: ReactNode;
  /** Before the title – a picture, an avatar. */
  icon?: ReactNode;
  /** A line below the title. */
  subtitle?: ReactNode;
  /** Closing – by default the whole pile it is in. */
  onClose?: () => void;
  /** Narrower than the default 1280 px – a profile rather than a diagram. */
  maxWidth?: number;
}>) => {
  const pile = usePile();
  const dialog = useRef<HTMLDialogElement>(null);
  const head = useRef<HTMLElement>(null);
  const [stuck, setStuck] = useState(false);
  const close = onClose ?? pile?.close ?? (() => undefined);
  const back = pile?.back ?? null;
  const motion = pile?.motion ?? "open";
  // Where the page starts – where it was left, on the way back.
  const startAt = useRef(pile?.scroll ?? 0);

  // Before the first paint: the page before closes in the same moment, so
  // the backdrop never blinks between them.
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!element.open) element.showModal();
    element.scrollTop = startAt.current;
    return () => {
      if (element.open) element.close();
    };
  }, []);

  const register = pile?.register;
  useLayoutEffect(() => {
    register?.(dialog.current, title);
  }, [register, title]);

  return (
    <dialog
      aria-label={title}
      className={[
        "stats-viz__dialog",
        `stats-viz__dialog--${motion}`,
        back ? "stats-viz__dialog--back" : "",
      ].join(" ")}
      // React's development mode mounts twice: the first unmount closes the
      // dialog, and its “close” event only arrives once it is open again. So
      // only a dialog that is really closed (Escape) counts.
      onClose={(event) => {
        if (!event.currentTarget.open) close();
      }}
      // A click on the backdrop lands on the dialog itself – as does one on
      // its scrollbar, which is inside it.
      onPointerDown={(event) => {
        const element = event.currentTarget;
        if (event.target !== element) return;
        const box = element.getBoundingClientRect();
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        ) {
          close();
        }
      }}
      onScroll={(event) => {
        const element = event.currentTarget;
        const name = head.current;
        // The name in the bar once the head's own has gone under it.
        const under = name ? name.offsetTop + name.offsetHeight - 64 : 48;
        setStuck(element.scrollTop > Math.max(8, under));
      }}
      ref={dialog}
      style={{ "--dialog-width": `${maxWidth}px` } as CSSProperties}
    >
      <div
        className={
          stuck ? "stats-viz__dialog-bar is-stuck" : "stats-viz__dialog-bar"
        }
      >
        {back && (
          <button
            className="stats-viz__dialog-back"
            onClick={back.go}
            title={`Back to ${back.kind.toLowerCase()} ${back.label}`}
            type="button"
          >
            <ChevronLeft aria-hidden="true" size={18} strokeWidth={2} />
            <span>
              <span className="stats-viz__dialog-back-kind">{back.kind}</span>{" "}
              {back.label}
            </span>
          </button>
        )}
        <span aria-hidden="true" className="stats-viz__dialog-title">
          {title}
        </span>
        <button
          aria-label="Close"
          className="stats-viz__dialog-x"
          onClick={close}
          title="Close"
          type="button"
        >
          <X aria-hidden="true" size={18} strokeWidth={2} />
        </button>
      </div>
      <div className="stats-viz__dialog-body">
        <header className="stats-viz__dialog-head" ref={head}>
          {icon && <span className="stats-viz__dialog-icon">{icon}</span>}
          <span className="stats-viz__dialog-name">
            <h3>{title}</h3>
            {subtitle && <span>{subtitle}</span>}
          </span>
          {aside && <span className="stats-viz__dialog-aside">{aside}</span>}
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
