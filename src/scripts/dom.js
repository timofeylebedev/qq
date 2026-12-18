// Shared DOM query, CSS token, reduced-motion, keyboard-focus, and toast helpers.

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Read a numeric pixel value from a CSS custom property on :root. */
export function cssPx(varName, fallback = 0) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  const value = parseFloat(raw);
  return Number.isFinite(value) ? value : fallback;
}

/** Read a duration in milliseconds from a CSS custom property on :root (supports `s` and `ms`). */
export function cssMs(varName, fallback = 0) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  if (!raw) return fallback;
  const value = parseFloat(raw);
  if (!Number.isFinite(value)) return fallback;
  return raw.endsWith("ms") ? value : value * 1000;
}

/** Site-relative root prefix emitted on <html> (`""`, `"../"`, `"../../"`, ...). */
export const siteRoot = () => document.documentElement.dataset.root || "";

const REDUCED_MOTION_MQ = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;

export const reducedMotion = () => !!REDUCED_MOTION_MQ?.matches;

/** Subscribe to runtime `prefers-reduced-motion` changes; returns an unsubscribe function. */
export function onReducedMotion(listener) {
  if (!REDUCED_MOTION_MQ) return () => {};
  const handler = () => listener(REDUCED_MOTION_MQ.matches);
  REDUCED_MOTION_MQ.addEventListener("change", handler);
  return () => REDUCED_MOTION_MQ.removeEventListener("change", handler);
}

// Track keyboard vs pointer modality so scripted focus rings show only after keyboard input (CLAUDE.md).
let keyed = false;
if (typeof document !== "undefined") {
  const setKeyed = (on) => {
    keyed = on;
    document.documentElement.toggleAttribute("data-keyed", on);
  };
  addEventListener(
    "keydown",
    (e) => {
      if (!e.metaKey && !e.altKey && !e.ctrlKey && !keyed) setKeyed(true);
    },
    true
  );
  addEventListener(
    "pointerdown",
    () => {
      if (keyed) setKeyed(false);
    },
    true
  );
}

/** Move focus programmatically while preserving keyboard-only focus ring semantics. */
export const focusFrom = (el, opts = {}) => el?.focus({ preventScroll: true, ...opts, focusVisible: keyed });

let toastTimer = 0;

/** Display a transient status toast at the bottom of the viewport. */
export function toast(text) {
  const message = String(text || "").trim();
  if (!message) return;
  const el = $("[data-toast]");
  if (!el) return;
  el.textContent = message;
  el.dataset.on = "";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => delete el.dataset.on, 2400);
}
