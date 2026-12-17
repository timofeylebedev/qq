// Saved quiz ("qq-taste") and feedback ("qq-feedback") storage + cross-page readers.
import { load, save } from "./shop.js";

export const TASTE = "qq-taste", FEEDBACK = "qq-feedback";
const num = (x) => Number.isFinite(x);

export const loadTaste = () => {
  const t = load(TASTE, {});
  return t?.v === 1 && t.answers && typeof t.answers === "object" && Array.isArray(t.picks) && t.picks.every((p) => p?.slug && p.name)
    && t.region?.center && ["bright", "body", "unusual"].every((k) => num(t.region.center[k]) && num(t.region.spread?.[k])) ? t : null;
};
export const saveTaste = (t) => {
  const rec = { v: 1, at: new Date().toISOString(), ...t }; save(TASTE, rec);
  try { return localStorage.getItem(TASTE) === JSON.stringify(rec); } catch { return false; }
};
export const loadFeedback = () => {
  const f = load(FEEDBACK, {});
  return f?.v === 1 && Array.isArray(f.answers) ? { ...f, answers: f.answers.filter((a) => a && typeof a.order === "string" && typeof a.slug === "string") } : null;
};

export function initSaved() {
  const t = loadTaste(), f = loadFeedback();
  const region = f?.region?.center && ["bright", "body", "unusual"].every((k) => num(f.region.center[k])) ? f.region : t?.region;
  if (region) {
    const ppl = document.querySelector("[data-people][data-close]");
    if (ppl) {
      const { w, close } = JSON.parse(ppl.dataset.close), c = region.center;
      for (const li of ppl.querySelectorAll("[data-pos]")) {
        const [bright, body, unusual] = li.dataset.pos.split(",").map(Number), pos = { bright, body, unusual };
        const g = Math.sqrt(Object.keys(w).reduce((s, k) => s + (w[k] * (pos[k] - c[k])) ** 2, 0)), line = li.querySelector(".buyer__close");
        if (!line) continue;
        line.querySelector("i")?.style.setProperty("--fill", Math.max(0.08, Math.min(1, 1 - g / 2.5)).toFixed(2));
        line.lastChild.textContent = close.find(([max]) => g < max)[1];
      }
    }
  }
  const mineEl = f && document.querySelector("[data-mine]");
  if (mineEl && f.mine?.[mineEl.dataset.mine]) { mineEl.textContent = f.mine[mineEl.dataset.mine]; mineEl.hidden = false; }
  if (!t) return;
  const fit = document.querySelector("[data-fit]"), bar = document.querySelector("[data-buybar]"), q = new URLSearchParams(location.search);
  const mf = fit && t.answers.method && t.answers.method !== "none" ? JSON.parse(fit.dataset.fit).methods[t.answers.method] : null;
  if (mf?.ok && bar && !q.has("roast") && !q.has("grind")) for (const [k, v] of [["roast", mf.roast], ["grind", mf.grind]]) {
    const r = [...bar.querySelectorAll(`input[name="${k}"]`)].find((x) => x.value === v);
    if (r && !r.checked) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }
  }
  const part = document.querySelector("[data-taste-part]");
  if (part) {
    const grid = part.querySelector("[data-taste-list]"), items = new Map([...grid.querySelectorAll("[data-taste-item]")].map((el) => [el.dataset.tasteItem, el]));
    for (const el of items.values()) el.hidden = true;
    for (const p of t.picks) { const el = items.get(p.slug); if (el) { el.querySelector("[data-taste-tag]").textContent = p.label; el.hidden = false; grid.append(el); } }
    part.querySelector("[data-taste-again]").setAttribute("href", `${document.documentElement.dataset.root || ""}catalog/?quiz`);
    part.hidden = false;
  }
}
