// Typed localStorage / sessionStorage helpers and saved visitor taste persistence.
import { AXES } from "./taste.js";

export const STORAGE_KEYS = {
  bag: "qq-bag",
  fav: "qq-fav",
  taste: "qq-taste",
  feedback: "qq-feedback",
  checkout: "qq-checkout",
  fbClosed: "qq-fb-closed",
  scrollPrefix: "qq-scroll:"
};

function readFrom(store, key, fallback) {
  try {
    const raw = store.getItem(key);
    if (raw == null) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed == null) return fallback;
    if (fallback != null) {
      if (Array.isArray(parsed) !== Array.isArray(fallback)) return fallback;
      if (typeof parsed !== typeof fallback) return fallback;
    }
    return parsed;
  } catch {
    return fallback;
  }
}

function writeTo(store, key, value) {
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const loadLocal = (key, fallback) => readFrom(localStorage, key, fallback);
export const saveLocal = (key, value) => writeTo(localStorage, key, value);
export const loadSession = (key, fallback) => readFrom(sessionStorage, key, fallback);
export const saveSession = (key, value) => writeTo(sessionStorage, key, value);

/** Load validated saved quiz result (schema v1) from localStorage, or null if absent/corrupt. */
export function loadTaste() {
  const saved = loadLocal(STORAGE_KEYS.taste, {});
  const valid =
    saved?.v === 1 &&
    saved.answers &&
    typeof saved.answers === "object" &&
    Array.isArray(saved.picks) &&
    saved.picks.every((p) => p?.slug && p.name) &&
    saved.region?.center &&
    AXES.every((axis) => Number.isFinite(saved.region.center[axis]) && Number.isFinite(saved.region.spread?.[axis]));
  return valid ? saved : null;
}

/** Persist a quiz result snapshot (schema v1) to localStorage. */
export function saveTaste(payload) {
  const record = { v: 1, at: new Date().toISOString(), ...payload };
  saveLocal(STORAGE_KEYS.taste, record);
  try {
    return localStorage.getItem(STORAGE_KEYS.taste) === JSON.stringify(record);
  } catch {
    return false;
  }
}

/** Load validated saved post-delivery feedback state (schema v1), or null if absent/corrupt. */
export function loadFeedback() {
  const saved = loadLocal(STORAGE_KEYS.feedback, {});
  if (saved?.v !== 1 || !Array.isArray(saved.answers)) return null;
  return {
    ...saved,
    answers: saved.answers.filter((a) => a && typeof a.order === "string" && typeof a.slug === "string")
  };
}

/** Persist updated post-delivery feedback state (schema v1). */
export function saveFeedback(payload) {
  return saveLocal(STORAGE_KEYS.feedback, { v: 1, at: new Date().toISOString(), ...payload });
}
