import { type RefObject, useLayoutEffect } from "react";

type Refs = {
  /** The container for area and bars – its size decides where the bars go. */
  area: RefObject<HTMLDivElement | null>;
  /** The grid of head, area and bars. */
  grid: RefObject<HTMLDivElement | null>;
  /** The drawing area itself. */
  stage: RefObject<HTMLDivElement | null>;
};

/**
 * The drawing area is the largest square that fits next to or above the
 * bars. What the bars need (grid minus area) is measured, not guessed –
 * depending on room they sit beside it or wrap below (--chrome-w,
 * --chrome-h on the container). Both sizes are read fresh every time: the
 * observer does not always report grid and area together, and stale values
 * made the size jump back and forth. Computed sizes instead of
 * getBoundingClientRect, so transforms (area on drop) do not count.
 *
 * Side by side (desktop, not enlarged) the card is then only as wide as
 * area and bars need – the cutter card gets the rest (--shape-w on the
 * layout, editor-app.tsx). Whether the bars sit beside the area is decided
 * by the room the card would have at half the width, as the `beside`
 * variant would (index.css) – a fitted card would keep whichever it shows.
 * If the area shows the other arrangement, the card first gets that room
 * back, so it can switch. The area's size goes to the layout as well
 * (--area-size): the cutter's view beside it is no taller, level with it.
 * Where the width limits the area, the card is only as tall as area and
 * bars (--shape-h) – no room left empty below them.
 */
export const useAreaFit = (refs: Refs) => {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the refs are stable
  useLayoutEffect(() => {
    const area = refs.area.current;
    const grid = refs.grid.current;
    const stage = refs.stage.current;
    const card = area?.parentElement;
    const layout = area?.closest("main");
    if (!area || !grid || !stage || !card || !layout) return;
    const desktop = window.matchMedia("(width >= 56rem)");
    const px = (value: string) => Number.parseFloat(value);
    /** The drawing card's width side by side – empty: half the row. */
    const cardWidth = (chromeW: number, chromeH: number) => {
      if (!desktop.matches || layout.hasAttribute("data-expanded")) return "";
      const rem = px(getComputedStyle(document.documentElement).fontSize);
      const { paddingLeft, paddingRight } = getComputedStyle(card);
      const padding = px(paddingLeft) + px(paddingRight);
      const room =
        (layout.clientWidth - px(getComputedStyle(layout).columnGap)) / 2 -
        padding;
      const height = area.clientHeight;
      const beside = room >= 30 * rem && room / height >= 0.88;
      if (beside !== chromeW > 0.5) return "";
      // As --s works it out (the area's grid, draw-canvas.tsx) – but at least
      // as wide as the bars below need to stay in one row (the 34rem query):
      // wrapped, they would take height from the area.
      const side = Math.max(
        12 * rem,
        Math.min(60 * rem, room - chromeW, height - chromeH)
      );
      const fit = Math.min(room, Math.max(side + chromeW, 34 * rem));
      return `${Math.ceil(fit + padding)}px`;
    };
    /**
     * The drawing card's height side by side, where it differs from the
     * window's: just area and bars where the width limits the area – the
     * window's height would leave room below them – or more where the bars
     * below need a wider area than the height allows. Worked out for the
     * room the window gives, as --s would: the arrangement that room shows
     * decides,
     * not the one of a card already shortened – else a window grown taller
     * would keep it. If the area shows the other arrangement, the full room
     * first, so it can switch.
     */
    const cardHeight = (chromeW: number, chromeH: number, barsW: number) => {
      if (!desktop.matches || layout.hasAttribute("data-expanded")) return "";
      const rem = px(getComputedStyle(document.documentElement).fontSize);
      const { paddingTop, paddingBottom } = getComputedStyle(card);
      const padding = px(paddingTop) + px(paddingBottom);
      // As editor-app.tsx: the window below the masthead, at least 45.25rem.
      const room =
        Math.max(window.innerHeight - 8.5 * rem, 45.25 * rem) - padding;
      const width = px(getComputedStyle(area).width);
      const beside = width >= 30 * rem && width / room >= 0.88;
      // Always set once measured: the guess in editor-app.tsx is only for
      // the page from the server.
      if (beside !== chromeW > 0.5) return `${Math.ceil(room + padding)}px`;
      const side = Math.max(
        12 * rem,
        barsW,
        Math.min(60 * rem, width - chromeW, room - chromeH)
      );
      return `${Math.ceil(chromeH + side + padding)}px`;
    };
    /**
     * Below the area, tools and actions share a row: the area is never
     * narrower than they need side by side – else the grid would widen
     * past --s and stand out of its card. Beside the area: nothing.
     */
    const barsWidth = (chromeW: number) => {
      if (chromeW > 0.5) return 0;
      const [tools, actions] = ["tools", "actions"].map((name) =>
        [...grid.children].find((child) =>
          getComputedStyle(child).gridArea.startsWith(name)
        )
      ) as (HTMLElement | undefined)[];
      if (!tools || !actions) return 0;
      return (
        tools.offsetWidth +
        actions.offsetWidth +
        2 * px(getComputedStyle(grid).columnGap)
      );
    };
    /** Sets the measured sizes; `true` if they changed. */
    const measure = () => {
      const outer = getComputedStyle(grid);
      const inner = getComputedStyle(stage);
      const chromeW = px(outer.width) - px(inner.width);
      const chromeH = px(outer.height) - px(inner.height);
      const width = `${chromeW.toFixed(2)}px`;
      const height = `${chromeH.toFixed(2)}px`;
      const fit = cardWidth(chromeW, chromeH);
      const side = `${px(inner.width).toFixed(2)}px`;
      const barsW = barsWidth(chromeW);
      const bars = `${barsW.toFixed(2)}px`;
      const tall = cardHeight(chromeW, chromeH, barsW);
      const changed =
        area.style.getPropertyValue("--chrome-w") !== width ||
        area.style.getPropertyValue("--chrome-h") !== height ||
        area.style.getPropertyValue("--bars-w") !== bars ||
        layout.style.getPropertyValue("--shape-w") !== fit ||
        layout.style.getPropertyValue("--shape-h") !== tall;
      area.style.setProperty("--chrome-w", width);
      area.style.setProperty("--chrome-h", height);
      area.style.setProperty("--bars-w", bars);
      // The area's size for the cutter card beside it: its view no taller,
      // level with it (editor-app.tsx).
      layout.style.setProperty("--area-size", side);
      if (tall) layout.style.setProperty("--shape-h", tall);
      else layout.style.removeProperty("--shape-h");
      if (fit) layout.style.setProperty("--shape-w", fit);
      else layout.style.removeProperty("--shape-w");
      return changed;
    };
    // Right away, before the first paint – the observer only reports once
    // the main thread is free (at start it is busy with the 3D cookies), and
    // until then the guessed sizes would show. Bars that wrap depend on the
    // size, so measure until it settles.
    for (let i = 0; i < 4 && measure(); i++);
    const observer = new ResizeObserver(() => measure());
    observer.observe(grid);
    observer.observe(stage);
    observer.observe(area);
    observer.observe(layout);
    // A window only grown taller resizes nothing of a shortened card.
    const resized = () => measure();
    window.addEventListener("resize", resized);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resized);
      layout.style.removeProperty("--shape-w");
      layout.style.removeProperty("--shape-h");
      layout.style.removeProperty("--area-size");
    };
  }, []);
};
