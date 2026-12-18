// Cross-page hydration from saved quiz ("qq-taste") and feedback ("qq-feedback") storage.
import { $, $$, siteRoot } from "./dom.js";
import { loadFeedback, loadTaste } from "./storage.js";
import { AXES } from "./taste.js";

export function initSaved() {
  const taste = loadTaste();
  const feedback = loadFeedback();
  const activeRegion =
    feedback?.region?.center && AXES.every((axis) => Number.isFinite(feedback.region.center[axis]))
      ? feedback.region
      : taste?.region;

  if (activeRegion) {
    const peopleEl = $("[data-people][data-close]");
    if (peopleEl) {
      const { w, close } = JSON.parse(peopleEl.dataset.close);
      const center = activeRegion.center;
      const fallbackLabel = close.at(-1)?.[1] || "";

      for (const item of $$("[data-pos]", peopleEl)) {
        const [bright, body, unusual] = item.dataset.pos.split(",").map(Number);
        if (![bright, body, unusual].every(Number.isFinite)) continue;
        const pos = { bright, body, unusual };
        const gap = Math.sqrt(Object.keys(w).reduce((sum, axis) => sum + (w[axis] * (pos[axis] - center[axis])) ** 2, 0));
        const closeLine = $(".buyer__close", item);
        if (!closeLine) continue;
        const fill = Math.max(0.08, Math.min(1, 1 - gap / 2.5)).toFixed(2);
        $("i", closeLine)?.style.setProperty("--fill", fill);
        const match = close.find(([max]) => gap < max);
        const label = match ? match[1] : fallbackLabel;
        if (closeLine.lastChild) closeLine.lastChild.textContent = label;
      }
    }
  }

  if (!taste) return;

  const fitEl = $("[data-fit]");
  const buybar = $("[data-buybar]");
  const query = new URLSearchParams(location.search);
  const methodId = taste.answers.method;
  const methodFit =
    fitEl && methodId && methodId !== "none" ? JSON.parse(fitEl.dataset.fit).methods?.[methodId] : null;

  if (methodFit?.ok && buybar && !query.has("roast") && !query.has("grind")) {
    for (const [name, value] of [
      ["roast", methodFit.roast],
      ["grind", methodFit.grind]
    ]) {
      const radio = $$(`input[name="${name}"]`, buybar).find((r) => r.value === value);
      if (radio && !radio.checked) {
        radio.checked = true;
        radio.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
  }

  const tastePart = $("[data-taste-part]");
  if (tastePart) {
    const grid = $("[data-taste-list]", tastePart);
    const items = new Map($$("[data-taste-item]", grid).map((el) => [el.dataset.tasteItem, el]));
    for (const el of items.values()) el.hidden = true;
    for (const pick of taste.picks) {
      const el = items.get(pick.slug);
      if (!el) continue;
      const tag = $("[data-taste-tag]", el);
      if (tag) tag.textContent = pick.label;
      el.hidden = false;
      grid.append(el);
    }
    $("[data-taste-again]", tastePart)?.setAttribute("href", `${siteRoot()}catalog/?quiz`);
    tastePart.hidden = false;
  }
}
