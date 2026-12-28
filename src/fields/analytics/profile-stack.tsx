"use client";

import {
  type PropsWithChildren,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import { AccountPage } from "./account-profile";
import { CutterProfile } from "./cutter-profile";
import {
  type Motion,
  type Pile,
  PileContext,
  PROFILE_KIND,
  type Profile,
  profileId,
} from "./profile-nav";
import { VisitorProfile } from "./visit-browser";

type Entry = { profile: Profile; scroll: number };

const Page = ({ profile }: { profile: Profile }) => {
  switch (profile.kind) {
    case "cutter":
      return <CutterProfile cutterKey={profile.key} />;
    case "visit":
      return <VisitorProfile visitKey={profile.key} />;
    case "account":
      return <AccountPage id={profile.id} />;
    default:
      return null;
  }
};

/**
 * The pile of profiles of one section (profile-nav.tsx): whatever inside it
 * opens a profile, opens it here – the first as an overlay, every further
 * one in its place, with a way back to the one before. A profile that is in
 * the pile already is gone back to rather than piled again – a cutter's
 * visitor's cutter is that cutter. Closing closes them all.
 */
export const ProfileHost = ({ children }: PropsWithChildren) => {
  const [pile, setPile] = useState<Entry[]>([]);
  const [motion, setMotion] = useState<Motion>("open");
  // The open page's dialog (its scroll position) and every page's title.
  const dialog = useRef<HTMLDialogElement | null>(null);
  const titles = useRef<string[]>([]);
  const current = useRef(pile);
  current.current = pile;

  const open = useCallback((profile: Profile) => {
    const entries = current.current;
    const scroll = dialog.current?.open ? dialog.current.scrollTop : null;
    if (scroll === null || entries.length === 0) {
      setMotion("open");
      setPile([{ profile, scroll: 0 }]);
      return;
    }
    const at = entries.findIndex(
      (entry) => profileId(entry.profile) === profileId(profile)
    );
    if (at === entries.length - 1) return;
    if (at >= 0) {
      setMotion("pop");
      setPile(entries.slice(0, at + 1));
      return;
    }
    setMotion("push");
    setPile([
      ...entries.slice(0, -1),
      { ...entries[entries.length - 1], scroll },
      { profile, scroll: 0 },
    ]);
  }, []);

  const close = useCallback(() => {
    dialog.current = null;
    titles.current = [];
    setPile([]);
  }, []);

  const back = useCallback(() => {
    setMotion("pop");
    setPile((entries) => entries.slice(0, -1));
  }, []);

  const base = useMemo<Pile>(
    () => ({
      open,
      close,
      back: null,
      scroll: 0,
      motion: "open",
      register: () => undefined,
    }),
    [open, close]
  );

  const depth = pile.length - 1;
  const top = pile[depth];
  const page: Pile | null = top
    ? {
        ...base,
        back:
          depth > 0
            ? {
                kind: PROFILE_KIND[pile[depth - 1].profile.kind],
                label: titles.current[depth - 1] ?? "Back",
                go: back,
              }
            : null,
        scroll: top.scroll,
        motion,
        register: (element, title) => {
          dialog.current = element;
          titles.current[depth] = title;
        },
      }
    : null;

  return (
    <PileContext.Provider value={base}>
      {children}
      {top && page && (
        <PileContext.Provider value={page}>
          {/* A page of its own each – its own dialog, scrolled where it was. */}
          <Page
            key={`${depth}:${profileId(top.profile)}`}
            profile={top.profile}
          />
        </PileContext.Provider>
      )}
    </PileContext.Provider>
  );
};
