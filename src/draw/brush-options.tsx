import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../cn";
import CookieSlider from "../components/cookie-slider";
import Segmented from "../components/segmented";
import { EMBOSS_INK, type Ink } from "../drawing";

type Props = {
  /**
   * Drawing, or something selected to change. Else (moving, nothing picked)
   * the room stays, empty – the move tool's hint is on the area.
   */
  shown: boolean;
  brush: number;
  /** The brush's width on the drawing area right now, in CSS px. */
  dot: number;
  onChange: (value: number) => void;
  /** The ink can change – for the pen, or something selected to recolour. */
  inks: boolean;
  ink: Ink;
  onInk: (ink: Ink) => void;
};

const LABEL = { cut: "draw.cut", emboss: "draw.emboss" } as const;
const HINT = { cut: "draw.cutHint", emboss: "draw.embossHint" } as const;

/**
 * Larger than this (only when zoomed in) the dot would fill its tile – as
 * tall as switch and slider together.
 */
const MAX_DOT = 80;

/**
 * Below the drawing area, in one box: the ink and the brush size. At the
 * left one dot exactly as wide as a stroke on the area, in the ink it draws
 * with, in a tile of its own as tall as the box's two rows; beside it the
 * inks as a switch with their names – “Cut out”, “Emboss”: what each does is
 * read, not guessed from a color (the hint as tooltip) – and below that the
 * slider. The eraser has the dot alone, in the same place. The tile keeps
 * its size, the dot grows in it out of the flow: dragging the slider moves
 * nothing – nor the measured height the area is sized by (use-area-fit.ts).
 * While moving with nothing selected it keeps its room, empty, so nothing
 * jumps – the move tool's hint stands on the area like the line tool's
 * (draw-canvas.tsx).
 */
const BrushOptions = ({
  shown,
  brush,
  dot,
  onChange,
  inks,
  ink,
  onInk,
}: Props) => {
  const { t } = useTranslation();

  return (
    <div className="grid min-w-0 items-center [grid-area:options]">
      <div
        className={cn(
          "col-start-1 row-start-1 grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-2xl bg-surface p-2 dark:bg-white/4",
          !shown && "invisible"
        )}
        inert={!shown}
      >
        {/* First, at a fixed place: the eraser (no switch) moves nothing.
            As tall as the switch's row (2.75rem), the gap and the slider
            (its cookie, 2.1rem) – framed like the switch beside it. */}
        <span
          aria-hidden
          className="relative row-span-2 size-[5.35rem] rounded-xl bg-surface-2"
        >
          <span
            className="absolute top-1/2 left-1/2 -translate-1/2 rounded-full bg-(--dot-ink) [transition:background-color_0.2s]"
            style={
              {
                width: `${Math.min(MAX_DOT, Math.max(2, dot))}px`,
                height: `${Math.min(MAX_DOT, Math.max(2, dot))}px`,
                // Black stays the page's ink color.
                "--dot-ink":
                  inks && ink === "emboss" ? EMBOSS_INK : "var(--color-ink)",
              } as CSSProperties
            }
          />
        </span>
        {/* As tall as the switch even without it (the eraser). */}
        <div className="flex min-h-11 items-center">
          {inks && (
            <Segmented
              // In its frame, as the share box's switch.
              className="shrink-0"
              label={t("draw.ink")}
              onChange={onInk}
              options={(["cut", "emboss"] as const).map((value) => ({
                value,
                title: t(HINT[value]),
                // Muted as “Cut out”, its ink's pink when hovered or chosen.
                label:
                  value === "emboss" ? (
                    <span
                      className="transition-colors in-aria-pressed:text-(--emboss) in-[button:hover]:text-(--emboss)"
                      style={{ "--emboss": EMBOSS_INK } as CSSProperties}
                    >
                      {t(LABEL[value])}
                    </span>
                  ) : (
                    t(LABEL[value])
                  ),
              }))}
              tone="card"
              value={ink}
            />
          )}
        </div>
        <div className="flex">
          <CookieSlider
            label={t("draw.brush")}
            max={64}
            min={6}
            onChange={onChange}
            step={1}
            value={brush}
          />
        </div>
      </div>
    </div>
  );
};

export default BrushOptions;
