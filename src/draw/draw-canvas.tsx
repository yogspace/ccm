import { FileUp, Spline, X, ZoomOut } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  type DragEvent,
  memo,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useSnapshot } from "valtio";
import { ANCHOR } from "../bezier";
import { cn } from "../cn";
import Button from "../components/button";
import CookieIcon from "../components/cookie-icon";
import Segmented from "../components/segmented";
import {
  cookieInIconButton,
  cookieInStageHint,
  stage,
  stageHint,
} from "../components/styles";
import { useMedia } from "../components/use-browser";
import { DRAW_RES as RES, selectionBox } from "../drawing";
import type { Point } from "../geometry/outline";
import { store, type Tool, useMmPerCanvas } from "../store";
import BrushOptions from "./brush-options";
import DrawActions from "./draw-actions";
import DrawGrid from "./draw-grid";
import {
  CuttingLine,
  GuideLines,
  HoverBox,
  MarqueeBox,
  SelectionFrame,
} from "./draw-marks";
import DrawTemplates from "./draw-templates";
import { outOfFrame } from "./frame";
import { pixelsPer, toPoint } from "./gesture-math";
import LineMarks from "./line-marks";
import Loupe from "./loupe";
import ShapeHead from "./shape-head";
import ToolPicker from "./tool-picker";
import { useAreaFit } from "./use-area-fit";
import { useDrawing } from "./use-drawing";
import { useKeys } from "./use-keys";
import { useLine } from "./use-line";
import { useMove } from "./use-move";
import { type Locate, usePen } from "./use-pen";
import { useStagePointer } from "./use-stage-pointer";
import { useZoom } from "./use-zoom";
import { toStage, type View } from "./view";

/** A button on the drawing area, at a spot in drawing-area pixels – through the view. */
const onStage = (view: View, [x, y]: Point, dx: string, dy: string) => {
  const [sx, sy] = toStage(view, x / RES, y / RES);
  return {
    left: `clamp(1.2rem, calc(${sx * 100}% + ${dx}), calc(100% - 1.2rem))`,
    top: `clamp(1.2rem, calc(${sy * 100}% + ${dy}), calc(100% - 1.2rem))`,
  };
};

/**
 * Drawing area with tools and templates. Tool, brush size, unit and the final
 * contour come from the store, every change of the drawing goes back there
 * (use-drawing.ts). Drawing (use-pen.ts), the line tool (use-line.ts),
 * moving (use-move.ts), zooming (use-zoom.ts), the pointers (use-stage-pointer.ts),
 * the keys (use-keys.ts), selection and undo stay local here.
 */
const DrawCanvas = () => {
  const { t } = useTranslation();
  const { tool, brush, ink, unit, cutter } = useSnapshot(store);
  const mmPerCanvas = useMmPerCanvas();
  const areaRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const brushCursorRef = useRef<HTMLSpanElement>(null);
  // The pointer is over the drawing area – its keys are the area's then.
  const over = useRef(false);
  const drawing = useDrawing();
  const { canvasRef, selection, frame, empty } = drawing;
  const zoom = useZoom(stageRef, drawing.setView);
  const { view } = zoom;
  const zoomed = view.s > 1.001;
  // The area's width on screen – the brush options' dot is as big as a
  // stroke there (as the brush preview, showBrush).
  const [stageWidth, setStageWidth] = useState(0);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() =>
      setStageWidth(stage.getBoundingClientRect().width)
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  /** Where on the area a pointer is, and how many area pixels a CSS pixel is. */
  const locate: Locate = (event) => {
    const rect = stageRef.current?.getBoundingClientRect() ?? new DOMRect();
    return {
      at: toPoint(event, rect, zoom.latest.current),
      per: pixelsPer(rect, zoom.latest.current),
    };
  };

  const pen = usePen(drawing, locate);
  const move = useMove(drawing, {
    locate,
    onEdit: (stroke) => editPoints(stroke),
  });
  const line = useLine(drawing, {
    tool,
    locate,
    onLeave: (stroke) => leavePoints(stroke),
  });
  const pointer = useStagePointer({
    tool,
    stage: stageRef,
    zoom,
    zoomed,
    move,
    line,
    pen,
  });
  const [dragging, setDragging] = useState(false);
  const mode =
    tool === "move"
      ? "move"
      : tool === "line" || tool === "points"
        ? "line"
        : "draw";
  // No hover: a finger – the hints say tap, not click.
  const touch = useMedia("(hover: none)");
  useAreaFit({ area: areaRef, grid: gridRef, stage: stageRef });

  // ---------- Brush preview ----------

  const hideBrush = () => {
    if (brushCursorRef.current) brushCursorRef.current.style.opacity = "0";
  };

  /**
   * A circle as big as the brush where it paints – at the pointer, and while
   * a line is drawn at its tip, which follows on its string (use-pen.ts).
   */
  const showBrush = (event: PointerEvent<HTMLDivElement>) => {
    const cursor = brushCursorRef.current;
    const area = stageRef.current;
    if (!cursor || !area) return;
    // Only with mouse or pen – touch has no hover.
    if (mode !== "draw" || event.pointerType === "touch") {
      hideBrush();
      return;
    }
    const rect = area.getBoundingClientRect();
    const v = zoom.latest.current;
    const size = (brush * rect.width * v.s) / RES;
    const tip = pen.tip();
    const [x, y] = tip
      ? toStage(v, tip[0] / RES, tip[1] / RES).map((n) => n * rect.width)
      : [event.clientX - rect.left, event.clientY - rect.top];
    cursor.style.width = cursor.style.height = `${size}px`;
    cursor.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px)`;
    cursor.style.opacity = "1";
  };

  // Another tool ends what the one before was at – a line being drawn stays
  // as far as it got.
  const chooseTool = (next: Tool) => {
    store.tool = next;
    move.cancel();
    drawing.select(null);
    hideBrush();
    if (stageRef.current) stageRef.current.style.cursor = "";
  };

  /** A line's points are edited – moving's own, with that line. */
  const editPoints = (stroke: number) => {
    chooseTool("points");
    line.edit(stroke);
  };

  /** Done with the points: back to moving, the line picked. */
  const leavePoints = (stroke: number | null) => {
    chooseTool("move");
    if (stroke !== null) drawing.select({ strokes: [stroke], rings: [] });
  };

  // The one anchored line in the selection – its points can be edited.
  const anchoredLines =
    tool === "move" && selection
      ? selection.strokes.filter((index) => {
          const stroke = drawing.drawing.current.strokes[index];
          return stroke?.anchors && !stroke.erase;
        })
      : [];
  const pickedLine = anchoredLines.length === 1 ? anchoredLines[0] : null;
  // The point picked on the line being edited – where to take it away.
  const editedAnchors =
    line.editing !== null
      ? drawing.drawing.current.strokes[line.editing]?.anchors
      : undefined;
  const pickedPoint: Point | null =
    editedAnchors && line.anchor !== null
      ? [
          editedAnchors[line.anchor * ANCHOR],
          editedAnchors[line.anchor * ANCHOR + 1],
        ]
      : null;
  // Stable for the memoised tool picker, yet always calls the current version.
  const chooseToolRef = useRef(chooseTool);
  chooseToolRef.current = chooseTool;
  const onChooseTool = useCallback(
    (next: Tool) => chooseToolRef.current(next),
    []
  );

  useKeys({
    tool,
    stage: stageRef,
    over,
    spaceHeld: pointer.spaceHeld,
    drawing,
    move,
    line,
    zoom,
    chooseTool,
    editPoints: () => {
      if (pickedLine !== null) editPoints(pickedLine);
    },
    leavePoints,
  });

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) drawing.importFile(file);
  };

  // The selection's top right corner – turned with its frame.
  const corner: Point | null = frame
    ? outOfFrame(frame, frame.w / 2, -frame.h / 2)
    : null;
  const hoverBox =
    mode === "move" && move.hover
      ? selectionBox(drawing.drawing.current, move.hover)
      : null;

  return (
    // Container for area and bars: its size decides whether the bars sit
    // beside or below the area (use-area-fit.ts). Desktop: the area becomes
    // the largest square that fits its card (editor-app.tsx), at window
    // height – enlarged as high as the window.
    <div
      className="mx-auto flex w-(--stage-size) flex-col @container/draw md:w-full md:items-center md:@container-size md:not-in-data-expanded:flex-1 md:in-data-expanded:h-[clamp(30rem,100dvh-3rem,68rem)]"
      ref={areaRef}
    >
      {/* One grid for head, area and bars – the head as wide as the area.
          Default: everything below the area – tools and undo & clear,
          below them ink and brush size full width (two rows: they don't fit
          between the two), then the templates. Unless
          the card is clearly taller than wide, the bars sit beside the area
          and it gets larger: tools on the left (drawing on top, undo & clear
          at the bottom), templates stacked on the right, only the brush size
          below – below the area the bars need a good 4× as much height as
          they need width beside it, so it pays off from 0.88 on. Desktop
          only (also enlarged): only there does the container know its
          height. There it is as wide as the area (--s): the card's room
          minus what the bars beside (--chrome-w) and below (--chrome-h)
          need, both measured – the fallbacks, what they measure on desktop,
          only apply until the first measurement. */}
      <div
        className="draw-grid grid w-(--s,auto) grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-5 gap-y-4 [grid-template-areas:'head_head_head'_'stage_stage_stage'_'tools_._actions'_'options_options_options'_'templates_templates_templates'] md:[--s:max(12rem,var(--bars-w,var(--bars-guess,22.15rem)),min(60rem,100cqw-var(--chrome-w,0px),100cqh-var(--chrome-h,23.95rem)))] md:beside:[--s:max(12rem,min(60rem,100cqw-var(--chrome-w,7.5rem),100cqh-var(--chrome-h,10.85rem)))] @max-[34rem]/draw:gap-x-3 beside:w-auto beside:grid-cols-[--spacing(12)_var(--s)_--spacing(12)] beside:grid-rows-[auto_var(--s)_auto] beside:gap-x-3 beside:gap-y-4 beside:[grid-template-areas:'._head_.'_'tools_stage_templates'_'._options_.']"
        ref={gridRef}
      >
        <ShapeHead />
        {/* Always square – otherwise the drawing area distorts everything on
            it. Anchors the error popup. It takes the pointers – what they do
            is use-stage-pointer.ts's: the tools, or the view. Nothing
            scrolls or zooms the page under it. */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: drawing with a pointer and a drop zone – importing also works via the button */}
        <div
          className={cn(
            stage,
            "group/stage aspect-square w-full min-w-0 touch-none select-none [grid-area:stage] [anchor-name:--drawing]",
            mode === "draw"
              ? "cursor-crosshair [@media(hover:hover)]:cursor-none"
              : mode === "line"
                ? "cursor-crosshair"
                : "cursor-default",
            dragging && "bg-accent-soft transform-[scale(0.985)]"
          )}
          onDragLeave={() => setDragging(false)}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDrop={onDrop}
          onPointerCancel={pointer.onUp}
          onPointerDown={pointer.onDown}
          onPointerEnter={() => {
            over.current = true;
          }}
          onPointerLeave={() => {
            over.current = false;
            pointer.onLeave();
            hideBrush();
          }}
          onPointerMove={(event) => {
            pointer.onMove(event);
            showBrush(event);
          }}
          onPointerUp={pointer.onUp}
          ref={stageRef}
        >
          <DrawGrid mmPerCanvas={mmPerCanvas} unit={unit} view={view} />
          {/* The drawing, through the view – it takes no pointer itself. */}
          <canvas
            className="pointer-events-none absolute inset-0 size-full"
            ref={canvasRef}
          />
          {cutter.outline.length > 0 && (
            <CuttingLine outline={cutter.outline} view={view} />
          )}
          {mode === "line" && (
            <LineMarks
              lines={line.lines}
              marks={line.marks}
              touch={touch}
              view={view}
            />
          )}
          {/* How the tool goes, in one place for all: the line tool always,
              the move tool while nothing is picked. */}
          {(mode === "line" || (mode === "move" && !selection)) && (
            <p className="pointer-events-none absolute bottom-2 left-1/2 z-2 w-max max-w-[calc(100%-1rem)] -translate-x-1/2 rounded-full bg-paper/90 px-3 py-1 text-center text-small text-muted">
              {mode === "move"
                ? t("draw.moveHint")
                : tool === "line"
                  ? t(touch ? "draw.lineHintTouch" : "draw.lineHint")
                  : t(touch ? "draw.pointsHintTouch" : "draw.pointsHint")}
            </p>
          )}
          {/* Round or corner – the points still to set, or the picked one:
              Alt does it with a mouse, a finger has none. */}
          {mode === "line" && line.kind && (
            <Segmented
              className="absolute top-2 left-1/2 z-3 -translate-x-1/2"
              label={t("draw.kind")}
              onChange={line.setKind}
              options={[
                { value: "smooth", label: t("draw.smooth") },
                { value: "corner", label: t("draw.corner") },
              ]}
              tone="card"
              value={line.kind}
            />
          )}
          {/* X at the picked point: takes it away (like Delete). */}
          {tool === "points" && pickedPoint && (
            <Button
              aria-keyshortcuts="Delete"
              aria-label={t("draw.removePoint")}
              className="absolute z-3 -translate-1/2"
              kind="icon"
              onClick={line.removePoint}
              style={onStage(view, pickedPoint, "22px", "-22px")}
              title={t("draw.removePoint")}
              type="button"
            >
              <CookieIcon
                className={cookieInIconButton}
                icing="#ff5fa8"
                icon={X}
                roll={8}
                size={40}
              />
            </Button>
          )}
          {mode === "move" && hoverBox && (
            <HoverBox box={hoverBox} view={view} />
          )}
          {mode === "move" && move.lines && (
            <GuideLines lines={move.lines} view={view} />
          )}
          {mode === "move" && frame && (
            <SelectionFrame frame={frame} knob={move.knob} view={view} />
          )}
          {mode === "move" && move.marquee && (
            <MarqueeBox box={move.marquee} view={view} />
          )}
          {/* X at the selection: removes it (like Delete) */}
          {mode === "move" && corner && !move.moving && (
            <Button
              aria-label={t("draw.removeSelection")}
              className="absolute z-3 -translate-1/2"
              kind="icon"
              onClick={drawing.removeSelected}
              style={onStage(view, corner, "22px", "-22px")}
              title={t("draw.removeSelection")}
              type="button"
            >
              <CookieIcon
                className={cookieInIconButton}
                icing="#ff5fa8"
                icon={X}
                roll={8}
                size={40}
              />
            </Button>
          )}
          {/* Below it, with one anchored line picked: edit its points (or a
              double click on it, or A). */}
          {mode === "move" && corner && pickedLine !== null && !move.moving && (
            <Button
              aria-keyshortcuts="A"
              aria-label={t("draw.points")}
              className="absolute z-3 -translate-1/2"
              kind="icon"
              onClick={() => editPoints(pickedLine)}
              style={onStage(view, corner, "22px", "30px")}
              title={t("draw.points")}
              type="button"
            >
              <CookieIcon
                className={cookieInIconButton}
                icing="#ff6a1f"
                icon={Spline}
                roll={-8}
                size={40}
              />
            </Button>
          )}
          {/* Zoomed in: back to the whole area (⌘0). */}
          {zoomed && (
            <Button
              aria-keyshortcuts="Meta+0"
              aria-label={t("draw.zoomReset")}
              className="absolute top-2 right-2 z-3"
              kind="icon"
              onClick={zoom.reset}
              title={t("draw.zoomReset")}
              type="button"
            >
              <CookieIcon
                className={cookieInIconButton}
                icing="#2a44ff"
                icon={ZoomOut}
                roll={10}
                size={40}
              />
            </Button>
          )}
          {/* Brush preview: a circle at the real brush size that follows the
              pointer (showBrush) */}
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute top-0 left-0 z-2 rounded-full border-[1.5px] border-[rgb(13_16_51/0.55)] bg-[rgb(13_16_51/0.06)] opacity-0 transition-opacity duration-150",
              tool === "eraser" && "border-dashed bg-white/55"
            )}
            ref={brushCursorRef}
          />
          <AnimatePresence>
            {empty && !dragging && !pen.penDown && !line.active && (
              <motion.div
                animate={{ opacity: 1, scale: 1 }}
                className={stageHint}
                exit={{ opacity: 0, scale: 0.94 }}
                initial={{ opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
              >
                <CookieIcon
                  className={cookieInStageHint}
                  kind="heart"
                  size={130}
                />
                <strong className="font-bold text-ink">{t("draw.hint")}</strong>
                <span>{t("draw.hintSub")}</span>
              </motion.div>
            )}
          </AnimatePresence>
          {dragging && (
            <div className={stageHint}>
              <CookieIcon
                className={cookieInStageHint}
                icing="#2a44ff"
                icon={FileUp}
                size={110}
              />
              <strong className="font-bold text-ink">{t("draw.drop")}</strong>
            </div>
          )}
        </div>
        {pointer.loupeOn && <Loupe ref={pointer.loupe} source={canvasRef} />}

        <ToolPicker onChoose={onChooseTool} tool={tool} />
        <BrushOptions
          brush={brush}
          dot={(brush * stageWidth * view.s) / RES}
          ink={ink}
          inks={tool !== "eraser" && (tool !== "move" || !!selection)}
          onChange={drawing.changeBrush}
          onInk={drawing.changeInk}
          shown={mode !== "move" || !!selection}
        />
        <DrawActions
          canRedo={drawing.canRedo}
          canUndo={drawing.canUndo}
          empty={empty}
          finishable={tool === "points" || line.active}
          onClear={drawing.clear}
          onFinish={
            tool === "line"
              ? line.finish
              : tool === "points"
                ? () => leavePoints(line.editing)
                : null
          }
          onRedo={drawing.redo}
          onUndo={drawing.undo}
        />
        <DrawTemplates
          onImport={drawing.importFile}
          onInsert={drawing.insertPreset}
        />
      </div>
    </div>
  );
};

// No props: re-renders only when something it reads in the store changes.
export default memo(DrawCanvas);
