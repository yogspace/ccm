"use client";

import { useMemo } from "react";
import { actionLabel } from "../../stats/actions";
import { type ActionRow, type KnownCutter, useAnalytics } from "./data";
import { cutterKey } from "./filters";
import { cutterLabel } from "./range";

/** Each visit's actions, in order – by the visit's key (its random id). */
export const useVisitActions = () => {
  const actions = useAnalytics().data?.actions;
  return useMemo(() => {
    const byVisit = new Map<string, ActionRow[]>();
    for (const action of actions ?? []) {
      if (!action.visit) continue;
      const list = byVisit.get(action.visit) ?? [];
      list.push(action);
      byVisit.set(action.visit, list);
    }
    for (const list of byVisit.values()) {
      list.sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    }
    return byVisit;
  }, [actions]);
};

/** A cutter's name – known, else “Drawing #a3f2”. */
const nameOf = (
  action: ActionRow,
  cutters: ReadonlyMap<string, KnownCutter>,
  shortCodes: ReadonlyMap<string, string>
) => {
  const key = cutterKey(action, shortCodes);
  return key ? (cutters.get(key)?.name ?? cutterLabel(key)) : null;
};

const ORIGIN_TEXT: Record<string, string> = {
  link: "from a link",
  "short-link": "from a short link",
  jar: "from the jar",
  template: "template",
  import: "SVG import",
};

/**
 * An action as a step of a visit: a mark, what happened – the cutter's name
 * where it is about one – and, below, where it came from.
 */
export const actionText = (
  action: ActionRow,
  cutters: ReadonlyMap<string, KnownCutter>,
  shortCodes: ReadonlyMap<string, string>
): { mark: string; text: string; sub: string | null; kept: boolean } => {
  const name = nameOf(action, cutters, shortCodes);
  const known = (() => {
    const key = cutterKey(action, shortCodes);
    return key ? cutters.get(key)?.kind : undefined;
  })();
  const sub = [action.origin ? ORIGIN_TEXT[action.origin] : null, known]
    .filter(Boolean)
    .join(" · ");
  const out = (mark: string, text: string, kept = false) => ({
    mark,
    text,
    sub: sub || null,
    kept,
  });
  switch (action.name) {
    case "cutter-opened":
      return out("◇", name ?? "A cutter");
    case "template":
      return out(
        "◇",
        `Template ${(action.ref && cutters.get(`template:${action.ref}`)?.name) || ""}`.trim()
      );
    case "svg-import":
      return out("◇", "SVG imported");
    case "drawing-started":
      return out("✎", "Drew");
    case "cookie-saved":
      return out("★", `Saved ${name ?? "it"} as a cookie`, true);
    case "download-3mf":
    case "card-download-3mf":
      return out("⬇", `3MF of ${name ?? "it"}`, true);
    case "download-stl":
    case "card-download-stl":
      return out("⬇", `STL of ${name ?? "it"}`, true);
    case "card-created":
      return out("✉", `Card with ${name ?? "it"}`, true);
    case "share-link":
      return out("↗", "Link copied", true);
    case "share-image":
      return out("↗", "Picture shared", true);
    case "save-image":
      return out("▣", "Picture saved", true);
    default:
      return out("·", actionLabel(action.name));
  }
};

/** The short trail in the list: “◇ Heart · ✎ Drew · ⬇ 3MF”. */
export const trailOf = (
  actions: ActionRow[],
  cutters: ReadonlyMap<string, KnownCutter>,
  shortCodes: ReadonlyMap<string, string>
) => {
  const parts: string[] = [];
  for (const action of actions) {
    const { mark, text } = actionText(action, cutters, shortCodes);
    const short =
      action.name.includes("3mf") || action.name.includes("stl")
        ? `${mark} ${action.name.includes("3mf") ? "3MF" : "STL"}`
        : action.name === "cookie-saved"
          ? `${mark} saved`
          : `${mark} ${text}`;
    if (parts.at(-1) !== short) parts.push(short);
  }
  return parts.join(" · ");
};
