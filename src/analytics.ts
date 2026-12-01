import { modelOf } from "./account/rules";
import type { ActionName, Origin } from "./stats/actions";
import { TRACKING } from "./stats/config";
import { shapeFingerprint } from "./stats/fingerprint";

/**
 * Anonymous statistics from the browser: a page view per load, and the
 * actions that matter (downloads, sharing, cards …). Only the page and the
 * referrer are sent – the server boils them down to coarse groups (see
 * collections/page-views.ts). Never the drawing, a name or a message: of the
 * creation only a fingerprint of its shape (stats/fingerprint.ts) and where
 * it came from.
 *
 * With the options in stats/config.ts also: a random visit id, kept ONLY in
 * this module's memory (no cookie, no storage – a reload or a new tab starts
 * a new visit), the step within the visit and the campaign of the first
 * page. (`timing` is not wired up here: it needs the skill's time beacon
 * and its /next/track/end route.)
 *
 * sendBeacon survives leaving the page (a download link, “open card”);
 * fetch with keepalive is the fallback. Statistics must never break the page.
 */
const send = (url: string, body: object) => {
  try {
    const data = new Blob([JSON.stringify(body)], {
      type: "application/json",
    });
    if (navigator.sendBeacon?.(url, data)) return;
    fetch(url, { method: "POST", body: data, keepalive: true }).catch(
      () => undefined
    );
  } catch {
    // Nothing to do – the page goes on.
  }
};

const randomId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** This page load's visit – gone with the page. */
const visit = TRACKING.visits ? randomId() : null;
let step = 0;

/** The path counted last – React's development double effects count once. */
let counted: string | null = null;

const campaign = () => {
  const query = new URLSearchParams(window.location.search);
  const parts = ["utm_source", "utm_medium", "utm_campaign"].map(
    (key) => query.get(key)?.trim().slice(0, 60) ?? ""
  );
  return parts.some(Boolean) ? parts : null;
};

/**
 * A page view – once per page load (editor.tsx, card/card-entry.tsx). Each
 * one is the next step of this load's visit.
 */
export const trackView = () => {
  const path = window.location.pathname;
  if (path === counted) return;
  counted = path;
  step += 1;
  send("/next/track", {
    path,
    // After client-side navigation document.referrer still names where the
    // visit came from – the later pages are internal.
    ref: step === 1 ? document.referrer : window.location.origin,
    ...(visit && { visit, step }),
    ...(TRACKING.campaigns && step === 1 ? { campaign: campaign() } : {}),
  });
};

type Extra = { shape?: string; origin?: Origin; ref?: string };

/** An action – in this page load's visit, like its page views. */
export const trackEvent = (name: ActionName, extra: Extra = {}) =>
  send("/next/action", {
    name,
    path: window.location.pathname,
    ...(visit && { visit }),
    ...extra,
  });

/**
 * An action about a creation – with the fingerprint of its shape (the
 * link's `s`), never the shape itself. `hash`: the creation's link, the
 * page's own by default.
 */
export const trackShapeEvent = async (
  name: ActionName,
  extra: Omit<Extra, "shape"> = {},
  hash = window.location.hash
) => {
  const model = modelOf(hash);
  let shape: string | undefined;
  try {
    shape = model ? await shapeFingerprint(model) : undefined;
  } catch {
    // No Web Crypto (an old browser): counted without the shape.
  }
  trackEvent(name, { ...extra, ...(shape && { shape }) });
};

let drew = false;
/** The first stroke of this page load – once. */
export const trackDrawingStarted = () => {
  if (drew) return;
  drew = true;
  trackEvent("drawing-started", { origin: "drawn" });
};
