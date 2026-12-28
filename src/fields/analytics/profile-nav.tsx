"use client";

import { createContext, useContext } from "react";

/**
 * The profiles the analytics open – a cutter, a visit, an account – and the
 * way between them. One overlay at a time: a profile opened from inside
 * another takes its place, with a way back to it (a cutter's visitor, that
 * visitor's cutters, its account …). The pile itself is kept by
 * profile-stack.tsx, once per section; the overlay (journey-overlay.tsx)
 * reads its way back from here.
 */
export type Profile =
  | { kind: "cutter"; key: string }
  | { kind: "visit"; key: string }
  | { kind: "account"; id: string };

/** How a page came in: opened, from the one below, or back to it. */
export type Motion = "open" | "push" | "pop";

export type Pile = {
  open: (profile: Profile) => void;
  close: () => void;
  /** The page below – what it is (“Cookie”), its title, the way back. */
  back: { kind: string; label: string; go: () => void } | null;
  /** Where the page was scrolled to when left – restored on the way back. */
  scroll: number;
  motion: Motion;
  /** The page's dialog and title – the next page's way back names it. */
  register: (dialog: HTMLDialogElement | null, title: string) => void;
};

export const PileContext = createContext<Pile | null>(null);

export const usePile = () => useContext(PileContext);

/** Opens a profile – in the section's pile (profile-stack.tsx `ProfileHost`). */
export const useOpenProfile = () => {
  const pile = useContext(PileContext);
  return pile?.open ?? (() => {});
};

/** What a profile is, in a word – on the way back to it. */
export const PROFILE_KIND: Record<Profile["kind"], string> = {
  cutter: "Cookie",
  visit: "Visitor",
  account: "Account",
};

/** A profile's identity – the same one is never piled twice. */
export const profileId = (profile: Profile) =>
  profile.kind === "account"
    ? `account:${profile.id}`
    : `${profile.kind}:${profile.key}`;
