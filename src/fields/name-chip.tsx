"use client";

/**
 * A name as a chip of its initials. Visitors' round, in the darker half of
 * the analytics' blue ramp, picked by the name; accounts' a rounded square
 * in their own color (custom.scss `--viz-account`) – shape and color both
 * tell an account from a visitor, so neither has to alone.
 */

/** Visitor chips in the darker half of the ramp, picked by the name. */
const STEPS = [3, 4, 5, 6] as const;

/** “Quiet Otter” → “QO” – the first letter of each word, three at most. */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((word) => [...word][0]?.toUpperCase() ?? "")
    .join("");

export const NameChip = ({
  name,
  size,
  account = false,
}: {
  name: string;
  size: number;
  /** An account's chip rather than a visitor's. */
  account?: boolean;
}) => {
  const shade =
    STEPS[
      [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) %
        STEPS.length
    ];
  return (
    <span
      aria-hidden="true"
      style={{
        alignItems: "center",
        background: account ? "var(--viz-account)" : `var(--viz-seq-${shade})`,
        borderRadius: account ? Math.round(size * 0.28) : 999,
        color: account
          ? "var(--viz-account-ink)"
          : `var(--viz-seq-ink-${shade})`,
        display: "inline-flex",
        flexShrink: 0,
        fontSize: size * 0.38,
        fontWeight: 600,
        height: size,
        justifyContent: "center",
        width: size,
      }}
    >
      {initials(name)}
    </span>
  );
};
