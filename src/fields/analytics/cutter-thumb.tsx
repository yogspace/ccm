"use client";

import { ChevronRight } from "lucide-react";
import { type KnownCutter, useAnalytics } from "./data";
import { useOpenProfile } from "./profile-nav";
import { cutterLabel } from "./range";

/**
 * A cutter's picture, filling its square – the online cookies' previews and
 * the gallery's pictures bring their own ground, so no frame shows around
 * them. Without a picture “#a3f2” for a drawing, else a letter.
 */
export const Thumb = ({
  cutterKey: key,
  known,
  name,
  size,
}: {
  cutterKey: string;
  known: KnownCutter | undefined;
  name: string;
  size: number;
}) => (
  <span
    className="stats-viz__thumb"
    style={{
      borderRadius: Math.round(size / 4.5),
      fontSize: Math.max(10, Math.round(size / 4)),
      height: size,
      width: size,
    }}
  >
    {known?.picture ? (
      // The preview's cutter stands small in its middle – a little closer.
      <img
        alt=""
        src={known.picture}
        style={
          known.kind === "Online cookie"
            ? { transform: "scale(1.3)" }
            : undefined
        }
      />
    ) : /^[0-9a-f]{12}$/.test(key) ? (
      `#${key.slice(0, 4)}`
    ) : (
      name.slice(0, 1).toUpperCase()
    )}
  </span>
);

/**
 * Cutters as rows to open – picture, name, what was done with it: in a
 * visit's or an account's profile, each opens the cutter's own in its place.
 */
export const CutterLinks = ({
  items,
}: {
  items: { key: string; note?: string }[];
}) => {
  const data = useAnalytics().data;
  const open = useOpenProfile();
  return (
    <ul className="stats-viz__cutter-links">
      {items.map(({ key, note }) => {
        const known = data?.cutters.get(key);
        const name = known?.name ?? cutterLabel(key);
        return (
          <li key={key}>
            <button
              aria-haspopup="dialog"
              onClick={() => open({ kind: "cutter", key })}
              type="button"
            >
              <Thumb cutterKey={key} known={known} name={name} size={40} />
              <span className="stats-viz__cutter-link-text">
                <strong>{name}</strong>
                <span>
                  {[known?.kind ?? "Own drawing", note]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <ChevronRight aria-hidden="true" size={16} strokeWidth={2} />
            </button>
          </li>
        );
      })}
    </ul>
  );
};
