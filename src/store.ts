/**
 * The app's state in one store (valtio): components read exactly what they
 * need via `useSnapshot(store)` and only re-render when that changes. Changes
 * go through the actions below (or straight to the proxy). Side effects –
 * cutter in the worker, link in the hash, cookie jar, scroll lock – are hooked up
 * once at start by `connectStore`.
 *
 * Large immutable data (drawing, contours, model) sits in the store via `ref`:
 * it is only ever replaced as a whole, never tracked or copied.
 */

import { flushSync } from "react-dom";
import { proxy, ref, snapshot, subscribe, useSnapshot } from "valtio";
import { trackShapeEvent } from "./analytics";
import {
  bakeCookie,
  jarClosed,
  loadJar,
  rememberJarClosed,
  type SavedCookie,
  storeJar,
  trimJar,
} from "./cookie-jar";
import { type Ink, traceLayer } from "./drawing";
import {
  type CutterParams,
  defaultParams,
  SIZE_RANGE,
} from "./geometry/cutter";
import type { CutterRequest, CutterResponse } from "./geometry/cutter-worker";
import type { MeshData } from "./geometry/mesh";
import { InputError, type Ring } from "./geometry/outline";
import { type Greeting, greetingUrl } from "./greeting";
import type { de } from "./i18n/de";
import { resolveShortShape, shortShapeMissing } from "./short-shape";
import { initialUnit, storeUnit, type Unit } from "./units";
import {
  type Drawing,
  hasEmboss,
  isEmptyDrawing,
  readHash,
  writeHash,
} from "./url-state";

type ErrorKey = keyof (typeof de)["errors"];

/** Stored via `ref`: valtio does not track it, snapshots hand it out unchanged. */
type Ref<T extends object> = ReturnType<typeof ref<T>>;

/**
 * Tool: draw freehand, draw lines point by point (straight or bent), erase
 * or move shapes – or edit a line's points (`points`, no button of its own:
 * it comes from a picked line).
 */
export type Tool = "pen" | "line" | "eraser" | "move" | "points";

type Cutter = {
  /** The geometry engine in the worker has loaded. */
  ready: boolean;
  mesh: Ref<MeshData> | null;
  /** Final contour, normalised to 0…1 – as an overlay on the drawing. */
  outline: Ref<Ring[]>;
  /** Icing of the baked cookie, normalised like the contour. */
  icing: Ref<Ring[]>;
  /** Where its embossing presses into the cookie, normalised too … */
  imprint: Ref<Ring[]>;
  /** … and the icing in it. */
  inlay: Ref<Ring[]>;
  error?: "engine" | "build";
};

type State = {
  /** Name of the creation – for file names, sharing and the link. */
  name: string;
  params: CutterParams;
  /** What was drawn, as vectors – this is what gets shared. */
  drawing: Ref<Drawing>;
  /** The traced contour of the drawing – the cutter is made from it. */
  rings: Ref<Ring[]>;
  /** What is drawn in the embossing ink, traced – pressed into the cookie. */
  emboss: Ref<Ring[]>;
  /** Error while reading the drawing or a file. */
  inputError?: ErrorKey;
  cutter: Cutter;
  unit: Unit;
  tool: Tool;
  /** Brush size in pixels of the drawing area. */
  brush: number;
  /** The pen's ink: cut out, or pressed into the cookie. */
  ink: Ink;
  /** Turntable of the 3D view. */
  autoRotate: boolean;
  /** Drawing area enlarged. */
  expanded: boolean;
  /** Open dialogs (imprint, sharing) – while > 0 the page does not scroll. */
  dialogs: number;
  /**
   * Scale: how many mm the drawing area is wide. It stays put while drawing –
   * then `params.size` follows what was drawn; moving the size slider changes
   * it instead (the grid zooms).
   */
  sheet: number;
  /** Creations kept as cookies (cookie-jar.ts), newest first. */
  jar: Ref<SavedCookie[]>;
  /** The cookie bar is open – on every visit, until closed. */
  jarOpen: boolean;
  /** The cookie saved last (its hash) – it pops into the bar. */
  lastSaved: string | null;
  /**
   * How often the browser's own came in (`boot`) – 0 while the page is as
   * the server rendered it.
   */
  booted: number;
};

/** Longest side of a set of contours (normalised 0…1), 0 if there are none. */
const extentOf = (rings: Ring[]) => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const ring of rings) {
    for (const [x, y] of ring) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return Math.max(0, maxX - minX, maxY - minY);
};

/** Without a shape: assume a drawing will fill about 70 % of the area. */
const EMPTY_SHARE = 0.7;

/** The scale at which `size` is the longest side of these contours. */
const sheetFor = (size: number, rings: Ring[]) =>
  size / (extentOf(rings) || EMPTY_SHARE);

/**
 * What every page starts with – on the server and in the browser alike, so
 * the page the server rendered is the one the browser takes over: nothing
 * drawn, the default dimensions. What the browser knows besides (the link,
 * the jar, the unit) comes right after (`boot`).
 */
const blank = readHash("");

export const store = proxy<State>({
  name: blank.name,
  params: { ...blank.params },
  drawing: ref(blank.drawing),
  rings: ref(blank.rings),
  emboss: ref([]),
  cutter: {
    ready: false,
    mesh: null,
    outline: ref([]),
    icing: ref([]),
    imprint: ref([]),
    inlay: ref([]),
  },
  unit: "mm",
  tool: "pen",
  brush: 24,
  ink: "cut",
  autoRotate: true,
  expanded: false,
  dialogs: 0,
  sheet: sheetFor(blank.params.size, blank.rings),
  jar: ref([]),
  jarOpen: false,
  lastSaved: null,
  inputError: undefined,
  booted: 0,
});

/**
 * A shared drawing (not just a contour) is traced only once the drawing area
 * paints it: that first trace sets the scale from the link's size instead of
 * changing the size.
 */
let calibrating = false;

/**
 * What the drawing area starts with once booted: the link's drawing. Old
 * links bring only the contour, new ones the drawing – then the contour
 * comes from tracing it (`trace`).
 */
export const initial = { drawing: blank.drawing, trace: false };

/**
 * The browser's own, taken over once the page is there (editor.tsx): a
 * short link made whole, the link's drawing, name and dimensions, the jar
 * and the unit kept on this device. `booted` counts up – the drawing area
 * paints what came (use-drawing.ts).
 */
export const boot = async () => {
  // Opened by a short link: its code, before it is made whole.
  const code = new URLSearchParams(window.location.hash.replace(/^#/, "")).get(
    "k"
  );
  await resolveShortShape();
  const shared = readHash(window.location.hash);
  const jar = loadJar();
  initial.drawing = shared.drawing;
  initial.trace = shared.rings.length === 0;
  calibrating = initial.trace && !isEmptyDrawing(shared.drawing);
  store.name = shared.name;
  store.params = { ...shared.params };
  store.drawing = ref(shared.drawing);
  store.rings = ref(shared.rings);
  store.sheet = sheetFor(shared.params.size, shared.rings);
  store.unit = initialUnit();
  store.jar = ref(jar);
  store.jarOpen = jar.length > 0 && !jarClosed();
  // A short link whose model is gone (short-shape.ts): said right away.
  if (shortShapeMissing()) store.inputError = "gone";
  store.booted += 1;
  // The statistics: a cutter opened – from the jar (openCookie), a short
  // link or a link with the drawing in it. Only its fingerprint goes.
  if (!isEmptyDrawing(shared.drawing)) {
    const fromJar = window.history.state?.from === "jar";
    void trackShapeEvent(
      "cutter-opened",
      fromJar
        ? { origin: "jar" }
        : code
          ? { origin: "short-link", ref: code }
          : { origin: "link" }
    );
  }
};

// ---------- Actions ----------

export const setName = (name: string) => {
  store.name = name;
};

export const setParam = <K extends keyof CutterParams>(
  key: K,
  value: CutterParams[K]
) => {
  store.params[key] = value;
  // A new size scales what was drawn: the grid zooms.
  if (key === "size") store.sheet = sheetFor(value, store.rings);
};

export const resetParams = () => {
  store.params = { ...defaultParams };
  store.sheet = sheetFor(defaultParams.size, store.rings);
};

export const setUnit = (unit: Unit) => {
  store.unit = unit;
  storeUnit(unit);
};

/**
 * After every stroke, import, undo or clear: keep the drawing, trace the
 * contour. The grid keeps its scale – what measures 50 mm on it becomes a
 * 50 mm cutter, so the size follows the drawing (within the slider's range).
 * With embossing, each ink is traced on its own – the drawing area shows
 * both in one.
 */
export const drawingChanged = (drawing: Drawing) => {
  store.drawing = ref(drawing);
  try {
    const embossed = hasEmboss(drawing);
    // Traced from the drawing itself – what the drawing area shows may be
    // zoomed in.
    const rings = traceLayer(drawing, "cut");
    store.rings = ref(rings);
    store.emboss = ref(embossed ? traceLayer(drawing, "emboss") : []);
    store.inputError = undefined;
    const extent = extentOf(rings);
    if (extent === 0) return;
    if (calibrating) {
      calibrating = false;
      store.sheet = store.params.size / extent;
      return;
    }
    // Small is fine (even a first dot); only beyond the maximum does the grid
    // have to give way.
    const size = Math.max(0.1, Math.round(extent * store.sheet * 10) / 10);
    const clamped = Math.min(SIZE_RANGE.max, size);
    store.params.size = clamped;
    if (clamped !== size) store.sheet = clamped / extent;
  } catch (cause) {
    store.inputError = cause instanceof InputError ? cause.code : "read";
  }
};

export const importFailed = (cause: unknown) => {
  console.error(cause);
  store.inputError = cause instanceof InputError ? cause.code : "read";
};

export const toggleAutoRotate = () => {
  store.autoRotate = !store.autoRotate;
};

/** Turning the 3D view yourself stops the turntable. */
export const stopAutoRotate = () => {
  store.autoRotate = false;
};

/**
 * Animate the layout switch with a view transition where the browser can. For
 * that React must render synchronously – so whoever reads `expanded`
 * subscribes with `useSnapshot(store, { sync: true })`.
 */
export const toggleExpanded = () => {
  const toggle = () =>
    flushSync(() => {
      store.expanded = !store.expanded;
    });
  if (document.startViewTransition) document.startViewTransition(toggle);
  else toggle();
};

/** A dialog opens or closes – while one is open, the page does not scroll. */
export const dialogOpened = () => {
  store.dialogs += 1;
};

export const dialogClosed = () => {
  store.dialogs = Math.max(0, store.dialogs - 1);
};

/** Link with the current drawing. */
const currentHash = () =>
  writeHash({
    name: store.name,
    params: { ...store.params },
    drawing: store.drawing,
  });

/** At the top the page is shared: without a language path, recipients land in their own language. */
export const pageUrl = () => `${window.location.origin}/`;

/**
 * Below, the creation: a link with the drawing, also without a language path
 * – on this site, unless `origin` names another (the live one, for MakerWorld).
 */
export const creationUrl = (origin = window.location.origin) =>
  `${origin}/${currentHash()}`;

/** The creation as a greeting card (its own page), in this language. */
export const greetingLink = (
  greeting: Greeting,
  lang: string,
  origin?: string
) => greetingUrl(currentHash(), greeting, lang, origin);

/**
 * Keeps the creation on screen as a cookie in the bar (the newest first; the
 * same creation only once) and opens the bar.
 */
/** Keeps the creation as a cookie in the bar; its hash, or null if none yet. */
export const saveCookie = () => {
  const { mesh, outline, icing, imprint, inlay } = store.cutter;
  if (!mesh || outline.length === 0) return null;
  const hash = currentHash();
  // Saved again, an online cookie stays online.
  const { code } = store.jar.find((other) => other.hash === hash) ?? {};
  const cookie = {
    ...bakeCookie({
      hash,
      name: store.name,
      size: store.params.size,
      outline,
      icing,
      imprint,
      inlay,
    }),
    ...(code && { code }),
  };
  store.jar = ref(
    trimJar([cookie, ...store.jar.filter((other) => other.hash !== hash)])
  );
  store.lastSaved = hash;
  setJarOpen(true);
  return hash;
};

/**
 * A cookie under another name (account/client.ts `renameCookie`): it takes
 * the place of the old one – one already under the new link goes. The
 * creation on screen, if it is this one, is renamed too.
 */
export const renameInJar = (hash: string, renamed: SavedCookie) => {
  const onScreen = currentHash() === hash;
  store.jar = ref(
    store.jar.flatMap((cookie) =>
      cookie.hash === hash
        ? [renamed]
        : cookie.hash === renamed.hash
          ? []
          : [cookie]
    )
  );
  if (store.lastSaved === hash) store.lastSaved = renamed.hash;
  if (onScreen) store.name = renamed.name;
};

/** Eats a cookie: it leaves the bar for good. */
export const eatCookie = (hash: string) => {
  store.jar = ref(store.jar.filter((cookie) => cookie.hash !== hash));
  if (store.jar.length === 0) store.jarOpen = false;
};

export const setJarOpen = (open: boolean) => {
  store.jarOpen = open;
  rememberJarClosed(!open);
};

/** Opens a saved creation: its link, loaded afresh (Back returns). */
export const openCookie = (hash: string) => {
  const { pathname, search } = window.location;
  // The history entry says where it came from – the statistics count it as
  // opened from the jar (boot), with nothing kept on the device.
  window.history.pushState({ from: "jar" }, "", `${pathname}${search}${hash}`);
  window.location.reload();
};

// ---------- Derived ----------

/** The error to show: the input first, then the cutter. */
export const useError = () => {
  const { inputError, cutter } = useSnapshot(store);
  return inputError ?? cutter.error;
};

/** Scale for the coordinate system: this many mm is the drawing area wide. */
export const useMmPerCanvas = () => useSnapshot(store).sheet;

// ---------- Side effects ----------

/**
 * Connects the store to the outside world; returns the cleanup (for useEffect).
 * - The cutter is built in a web worker, so drawing and sliders stay smooth.
 *   Answers to outdated jobs are dropped.
 * - The link in the address bar follows the state, so it can be shared any
 *   time – once nothing has happened for a while.
 * - Open dialogs lock scrolling.
 */
export const connectStore = () => {
  const worker = new Worker(
    new URL("./geometry/cutter-worker.ts", import.meta.url),
    { type: "module" }
  );
  let latest = 0;
  worker.onmessage = ({ data }: MessageEvent<CutterResponse>) => {
    if (data.type === "ready") store.cutter.ready = true;
    else if (data.type === "engine-error") store.cutter.error = "engine";
    else if (data.id !== latest) return;
    else if (data.type === "result") {
      store.cutter = {
        ready: true,
        mesh: data.mesh && ref(data.mesh),
        outline: ref(data.outline),
        icing: ref(data.icing),
        imprint: ref(data.imprint),
        inlay: ref(data.inlay),
      };
    } else store.cutter.error = "build";
  };
  const build = () => {
    // A copy of the dimensions: postMessage cannot clone the proxy itself.
    const request: CutterRequest = {
      id: ++latest,
      rings: store.rings,
      emboss: store.emboss,
      params: { ...store.params },
    };
    worker.postMessage(request);
  };

  let linkTimer = 0;
  const writeLink = () => {
    clearTimeout(linkTimer);
    linkTimer = window.setTimeout(() => {
      const { pathname, search } = window.location;
      window.history.replaceState(
        null,
        "",
        `${pathname}${search}${currentHash()}`
      );
    }, 300);
  };

  const lockScroll = () =>
    document.documentElement.toggleAttribute("data-locked", store.dialogs > 0);

  // Changes arrive batched. What changed shows from comparing snapshots:
  // unchanged parts keep their identity.
  let last = snapshot(store);
  const unsubscribe = subscribe(store, () => {
    const next = snapshot(store);
    const changed = (key: keyof State) => next[key] !== last[key];
    if (changed("rings") || changed("emboss") || changed("params")) build();
    if (changed("name") || changed("params") || changed("drawing")) writeLink();
    if (changed("dialogs")) lockScroll();
    if (changed("jar")) storeJar(store.jar);
    last = next;
  });

  build();
  // The link only once the page has read it (`boot`) – the blank start
  // must not stand in for it, a short link still being fetched least of all.
  if (store.booted) writeLink();
  lockScroll();

  return () => {
    unsubscribe();
    clearTimeout(linkTimer);
    worker.terminate();
  };
};
