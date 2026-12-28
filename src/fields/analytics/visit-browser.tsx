"use client";

import { Fragment, type KeyboardEvent, useMemo, useRef, useState } from "react";
import { LOCALE, TRACKING } from "../../stats/config";
import { atlasKey, countryName, languageName } from "../../stats/country-codes";
import { FUNNEL } from "../../stats/funnel";
import { type Journey, journeysOf } from "../../stats/journeys";
import { pathLabel } from "../../stats/page-names";
import { countryFlag } from "../../stats/visit-name";
import { NameChip } from "../name-chip";
import { AccountLink } from "./account-profile";
import { CutterLinks } from "./cutter-thumb";
import { type ActionRow, useAnalytics } from "./data";
import { cutterKey, visitKey } from "./filters";
import { CountryMap } from "./geo-map";
import { Overlay, type TimelineEvent, VisitTimeline } from "./journey-overlay";
import { Badge, duration, fmt, INK, MUTED, TEXT } from "./parts";
import { useOpenProfile } from "./profile-nav";
import { actionText, trailOf, useVisitActions } from "./trail";

/**
 * The visitors (`TRACKING.visits`) as a scrollable list, newest first and
 * grouped by day, under made-up names – device, place, when and how many
 * pages at a glance. A click opens the visitor's profile (the facts beside
 * the country on a map, its cutters, its path page by page) – an account's
 * row the account's. Arrow keys walk the list.
 *
 * A visit is one tab's random id: no person behind it can be recognized, and
 * the same person is a new visit – with a new name – after a reload. Logged
 * in, it goes by its account instead: the account's label (“Brave
 * Albatross”, or what the admin made of it) on a chip of the account color,
 * square where visitors' are round, “Account” beside it; the visit's own
 * name moves to the profile. Not logged in, it is an anonymous visitor –
 * whatever device it was on.
 */

const stamp = (t: number) =>
  new Date(t).toLocaleString(LOCALE, {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

const clock = (t: number) =>
  new Date(t).toLocaleTimeString(LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
  });

/** The calendar day of a moment – for the day headings in the list. */
const dayOf = (t: number) => new Date(t).toDateString();

/** “Today”, “Yesterday”, else the date (“Fr., 13.11.”). */
const dayLabel = (t: number) => {
  const day = new Date(t);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return "Today";
  if (day.toDateString() === yesterday.toDateString()) return "Yesterday";
  return day.toLocaleDateString(LOCALE, {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
};

const when = (journey: Journey) =>
  clock(journey.end) === clock(journey.start)
    ? stamp(journey.start)
    : `${stamp(journey.start)} – ${clock(journey.end)}`;

const pagesOf = (journey: Journey) =>
  `${journey.steps.length} ${journey.steps.length === 1 ? "page" : "pages"}`;

/** “🇩🇪 Germany” – null without a location (`TRACKING.origin`). */
const country = (journey: Journey) =>
  journey.country
    ? `${countryFlag(journey.country)} ${countryName(journey.country)}`.trim()
    : null;

/** “🇩🇪 Munich, Bavaria, Germany” – as fine as it was stored. */
const place = (journey: Journey) =>
  journey.country
    ? `${countryFlag(journey.country)} ${[
        journey.city,
        journey.region,
        countryName(journey.country),
      ]
        .filter(Boolean)
        .join(", ")}`.trim()
    : null;

/** The list's place column: the city where there is one, else the country. */
const shortPlace = (journey: Journey) =>
  journey.country
    ? `${countryFlag(journey.country)} ${journey.city || countryName(journey.country)}`.trim()
    : null;

/** Who a visit was: its account, by the label – else its made-up name. */
type Who = { name: string; account: string | null };

const useWho = () => {
  const names = useAnalytics().data?.accountNames;
  return (journey: Journey): Who => {
    const name = journey.account && names?.get(journey.account);
    return name && journey.account
      ? { name, account: journey.account }
      : { name: journey.name, account: null };
  };
};

/** The chip of a visitor – or of its account. */
const Chip = ({ who, size }: { who: Who; size: number }) => (
  <NameChip account={Boolean(who.account)} name={who.name} size={size} />
);

/** Logged in on how many of its pages – in words. */
const loggedInOn = (journey: Journey) =>
  journey.loggedIn === journey.steps.length
    ? journey.steps.length === 1
      ? "logged in"
      : "logged in on every page"
    : `logged in on ${journey.loggedIn} of ${journey.steps.length} pages`;

/** “Account” beside an account's name – the word, not the color alone. */
const AccountMark = ({ journey, who }: { journey: Journey; who: Who }) =>
  who.account ? (
    <Badge
      account
      title={`Logged in${
        journey.loggedIn < journey.steps.length
          ? ` on ${journey.loggedIn} of ${journey.steps.length} pages`
          : ""
      } – visit “${journey.name}”`}
    >
      Account
    </Badge>
  ) : null;

/** Neighboring pages in a visit's dots tell apart by their step of the ramp. */
const DOT_STEPS = [4, 2, 5, 3, 6] as const;

/** A visit's pages as a row of dots – the length of the path at a glance. */
const PathDots = ({ journey }: { journey: Journey }) => (
  <span
    aria-hidden="true"
    style={{ alignItems: "center", display: "inline-flex", gap: 3 }}
  >
    {journey.steps.slice(0, 12).map((step, i) => (
      <span
        key={`${step.at}-${i.toString()}`}
        style={{
          background: `var(--viz-seq-${DOT_STEPS[i % DOT_STEPS.length]})`,
          borderRadius: 999,
          height: 6,
          width: 6,
        }}
      />
    ))}
    {journey.steps.length > 12 && (
      <span style={{ color: MUTED, fontSize: 10, lineHeight: 1 }}>+</span>
    )}
  </span>
);

/** What a visit kept: “cookie, download” – nothing: null. */
const keptOf = (actions: ActionRow[]) => {
  const kinds = [
    actions.some((a) => a.name === "cookie-saved") && "cookie",
    actions.some((a) => a.name.includes("download")) && "download",
    actions.some((a) => a.name === "card-created") && "card",
    actions.some((a) =>
      ["share-link", "share-image", "save-image"].includes(a.name)
    ) && "shared",
  ].filter(Boolean);
  return kinds.length ? kinds.join(", ") : null;
};

/** The facts that aren't in the overlay's head already – as small tiles. */
const facts = (
  journey: Journey,
  who: Who,
  actions: ActionRow[],
  cutters: number
): [string, string][] => {
  const lastAt = Math.max(
    journey.end,
    ...actions.map((a) => new Date(a.createdAt).getTime())
  );
  const minutes = Math.round((lastAt - journey.start) / 60_000);
  return (
    [
      // Always: logged in (and how) – or anonymous.
      [
        "Account",
        who.account ? `${who.name} · ${loggedInOn(journey)}` : "Anonymous",
      ],
      ["Language", journey.language ? languageName(journey.language) : null],
      ["Device", journey.deviceClass],
      ["System", journey.os],
      ["Browser", journey.browser],
      ["Came from", journey.source],
      ["Cutters", actions.length ? String(cutters) : null],
      ["Kept", actions.length ? (keptOf(actions) ?? "nothing") : null],
      [
        "Time on site",
        TRACKING.timing && journey.timed
          ? duration(journey.seconds)
          : actions.length && minutes > 0
            ? `${minutes} min, first to last step`
            : null,
      ],
    ] as [string, string | null][]
  ).filter((row): row is [string, string] => Boolean(row[1]));
};

/** What a visit did with each cutter: “opened · downloaded · kept”. */
const cutterNotes = (
  actions: ActionRow[],
  shortCodes: ReadonlyMap<string, string>
) => {
  const notes = new Map<string, Set<string>>();
  for (const action of actions) {
    const key = cutterKey(action, shortCodes);
    if (!key) continue;
    const note = notes.get(key) ?? new Set<string>();
    notes.set(key, note);
    if (action.name === "cutter-opened") note.add("opened");
    if (FUNNEL.downloaded.has(action.name)) note.add("downloaded");
    if (FUNNEL.kept.has(action.name)) note.add("kept");
    if (FUNNEL.shared.has(action.name)) note.add("shared");
  }
  return [...notes.entries()].map(([key, note]) => ({
    key,
    note: [...note].join(" · ") || undefined,
  }));
};

/**
 * One visitor: on the left the facts with the country's map below, on the
 * right its cutters (each opens its own profile) and the path – it gets the
 * height. Name, place and time stand in the overlay's head.
 */
const VisitorDetail = ({ journey, who }: { journey: Journey; who: Who }) => {
  const mapKey = journey.country ? atlasKey(journey.country) : null;
  const data = useAnalytics().data;
  const actions = useVisitActions().get(journey.key) ?? [];
  const cutters = data ? cutterNotes(actions, data.shortCodes) : [];
  const events: TimelineEvent[] = data
    ? actions.map((action) => ({
        at: new Date(action.createdAt).getTime(),
        ...actionText(action, data.cutters, data.shortCodes),
      }))
    : [];
  return (
    <div className="stats-viz__visitor">
      <div className="stats-viz__visitor-about">
        <dl className="stats-viz__facts">
          {facts(journey, who, actions, cutters.length).map(
            ([label, value]) => (
              <div className="stats-viz__fact" key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            )
          )}
        </dl>
        {mapKey && (
          <CountryMap
            countryKey={mapKey}
            height={160}
            label={country(journey)}
          />
        )}
      </div>
      <section className="stats-viz__visitor-path">
        {cutters.length > 0 && (
          <>
            <h4 className="stats-viz__eyebrow">
              {cutters.length === 1 ? "Its cutter" : "Its cutters"}
            </h4>
            <CutterLinks items={cutters} />
          </>
        )}
        <h4 className="stats-viz__eyebrow">Path · {pagesOf(journey)}</h4>
        <VisitTimeline events={events} journey={journey} />
      </section>
    </div>
  );
};

/**
 * A visitor's profile – by its key, from all the days kept, so it opens
 * the same from any list. Logged in, its account is a click away: all its
 * visits, on every device.
 */
export const VisitorProfile = ({ visitKey: key }: { visitKey: string }) => {
  const raw = useAnalytics().raw;
  const whoOf = useWho();
  const open = useOpenProfile();
  const journey = useMemo(() => {
    const views = raw?.views.filter((view) => visitKey(view) === key) ?? [];
    return views.length ? journeysOf(views, pathLabel)[0] : null;
  }, [raw, key]);
  if (!journey) {
    return (
      <Overlay title="Visit">
        <p className="stats-viz__quiet">Not in the days kept any more.</p>
      </Overlay>
    );
  }
  const who = whoOf(journey);
  const account = who.account;
  return (
    <Overlay
      aside={
        account ? (
          <>
            <AccountMark journey={journey} who={who} />
            <button
              aria-haspopup="dialog"
              className="stats-viz__pill"
              onClick={() => open({ kind: "account", id: account })}
              type="button"
            >
              All its visits →
            </button>
            <AccountLink id={account} />
          </>
        ) : undefined
      }
      icon={<Chip size={56} who={who} />}
      maxWidth={900}
      subtitle={subtitle(journey, who)}
      title={who.name}
    >
      <VisitorDetail journey={journey} who={who} />
    </Overlay>
  );
};

/** Below the name: the visit's own name (if it goes by its account), place, time. */
const subtitle = (journey: Journey, who: Who) =>
  [who.account ? `visit ${journey.name}` : null, place(journey), when(journey)]
    .filter(Boolean)
    .join(" · ");

/** An account's line in the list: its visits and devices together. */
const accountLine = (group: Journey[]) => {
  const devices = new Set(group.map((journey) => journey.device)).size;
  return [
    `${fmt(group.length)} ${group.length === 1 ? "visit" : "visits"}`,
    `${fmt(devices)} ${devices === 1 ? "device" : "devices"}`,
    group[0]?.source && group[0].source !== "—"
      ? `last from ${group[0].source}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
};

/** The device line below a name: class, system, browser, where from. */
const deviceLine = (journey: Journey) =>
  [
    journey.deviceClass,
    journey.os,
    journey.browser,
    journey.source && journey.source !== "—" ? `from ${journey.source}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

export const VisitBrowser = ({
  journeys,
  inside = false,
  groupAccounts = false,
}: {
  journeys: Journey[];
  /**
   * One row per account – its latest visit standing for all of them, on
   * every device; a click opens the account's profile. Anonymous visits
   * stay one row each.
   */
  groupAccounts?: boolean;
  /**
   * Inside a profile: no place column, no frame and no height of its own –
   * the profile scrolls, not the list.
   */
  inside?: boolean;
}) => {
  // The row the arrow keys are on.
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const whoOf = useWho();
  const byVisit = useVisitActions();
  const known = useAnalytics().data;
  const open = useOpenProfile();
  // An account's visits, latest first – its first one stands for all.
  const groups = new Map<string, Journey[]>();
  const rows: Journey[] = [];
  for (const journey of journeys) {
    if (groupAccounts && journey.account) {
      const group = groups.get(journey.account);
      if (group) {
        group.push(journey);
        continue;
      }
      groups.set(journey.account, [journey]);
    }
    rows.push(journey);
  }
  const groupOf = (journey: Journey) =>
    journey.account ? groups.get(journey.account) : undefined;
  const index = Math.max(
    0,
    rows.findIndex((journey) => journey.key === focusKey)
  );
  const current = rows[index];

  if (!current) {
    return (
      <p style={{ color: MUTED, fontSize: 13, margin: 0 }}>
        No visitors in this time range.
      </p>
    );
  }

  const move = (next: number) => {
    const journey = rows[Math.min(rows.length - 1, Math.max(0, next))];
    setFocusKey(journey.key);
    list.current
      ?.querySelector<HTMLButtonElement>(`[data-visit="${journey.key}"]`)
      ?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const step =
      event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowUp"
          ? -1
          : event.key === "Home"
            ? -rows.length
            : event.key === "End"
              ? rows.length
              : 0;
    if (!step) return;
    event.preventDefault();
    move(index + step);
  };

  return (
    <ul
      aria-label={`${fmt(rows.length)} visitors`}
      className={
        inside
          ? "stats-viz__visit-list stats-viz__visit-list--within"
          : TRACKING.origin
            ? "stats-viz__visit-list"
            : "stats-viz__visit-list stats-viz__visit-list--no-place"
      }
      onKeyDown={onKeyDown}
      ref={list}
    >
      {rows.map((journey, i) => (
        <Fragment key={journey.key}>
          {(i === 0 || dayOf(rows[i - 1].start) !== dayOf(journey.start)) && (
            <li aria-hidden="true" className="stats-viz__visit-day">
              {dayLabel(journey.start)}
            </li>
          )}
          <li>
            <button
              aria-haspopup="dialog"
              className="stats-viz__visit-item"
              data-visit={journey.key}
              onClick={() => {
                setFocusKey(journey.key);
                open(
                  groupOf(journey) && journey.account
                    ? { kind: "account", id: journey.account }
                    : { kind: "visit", key: journey.key }
                );
              }}
              onFocus={() => setFocusKey(journey.key)}
              // One tab stop for the whole list – the arrows do the rest.
              tabIndex={journey.key === current.key ? 0 : -1}
              type="button"
            >
              <span className="stats-viz__visit-when">
                {clock(journey.start)}
              </span>
              <Chip size={30} who={whoOf(journey)} />
              <span className="stats-viz__visit-who">
                <span
                  style={{
                    alignItems: "center",
                    display: "flex",
                    gap: 6,
                    minWidth: 0,
                  }}
                >
                  <span
                    style={{
                      color: INK,
                      fontSize: 13,
                      fontWeight: 600,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {whoOf(journey).name}
                  </span>
                  <AccountMark journey={journey} who={whoOf(journey)} />
                </span>
                <span
                  style={{
                    color: MUTED,
                    fontSize: 11,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {groupOf(journey)
                    ? accountLine(groupOf(journey) ?? [])
                    : deviceLine(journey)}
                </span>
                {known &&
                (groupOf(journey) ?? [journey]).some(
                  (j) => byVisit.get(j.key)?.length
                ) ? (
                  <span
                    style={{
                      color: TEXT,
                      fontSize: 11,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {trailOf(
                      (groupOf(journey) ?? [journey]).flatMap(
                        (j) => byVisit.get(j.key) ?? []
                      ),
                      known.cutters,
                      known.shortCodes
                    )}
                  </span>
                ) : null}
              </span>
              {!inside && TRACKING.origin && (
                <span
                  className="stats-viz__visit-where"
                  title={place(journey) ?? undefined}
                >
                  {shortPlace(journey) ?? "—"}
                </span>
              )}
              <span className="stats-viz__visit-path">
                {groupOf(journey) ? (
                  <span className="stats-viz__visit-pages">
                    {fmt(groupOf(journey)?.length ?? 1)}{" "}
                    {groupOf(journey)?.length === 1 ? "visit" : "visits"}
                  </span>
                ) : (
                  <>
                    <PathDots journey={journey} />
                    <span className="stats-viz__visit-pages">
                      {pagesOf(journey)}
                    </span>
                  </>
                )}
              </span>
            </button>
          </li>
        </Fragment>
      ))}
    </ul>
  );
};
