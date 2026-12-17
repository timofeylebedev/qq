// Adaptive navbar/tabbar grounds following the section under them, plus mobile burger menu.
import { y, height, onScroll, target } from "./scroller.js";

export function initNav() {
  const nav = document.querySelector("[data-nav]");
  if (!nav) return;
  const tabbar = document.querySelector("[data-tabbar]"), root = document.documentElement;
  const grounds = [...document.querySelectorAll("main [data-ground], [data-page] > footer[data-ground], body > footer[data-ground]")];
  const at = (py) => { let best = null, h = Infinity; for (const el of grounds) { const r = el.getBoundingClientRect(); if (r.top <= py && r.bottom > py && r.height < h) { best = el.dataset.ground; h = r.height; } } return best; };
  const under = (t, b, down) => (down ? at(b - 0.5) : at(t + 0.5)) || at((t + b) / 2);
  const first = grounds[0]?.dataset.ground || "paper", last = grounds.at(-1)?.dataset.ground || "paper";
  let queued = false, lastY = null, down = true;
  const update = () => {
    queued = false;
    if (!grounds.length) return;
    const sy = y(), full = height(), fresh = lastY === null || Math.abs(sy - lastY) > innerHeight / 2;
    if (lastY !== null && sy !== lastY) down = sy > lastY;
    lastY = sy;
    const set = (bar, g) => {
      if (!g || bar.dataset.ground === g) return;
      if (fresh) { bar.dataset.instant = ""; requestAnimationFrame(() => requestAnimationFrame(() => delete bar.dataset.instant)); }
      bar.dataset.ground = g;
    };
    set(nav, sy <= 0 ? first : fresh ? at(nav.offsetHeight / 2) : under(0, nav.offsetHeight, down));
    if (tabbar?.offsetHeight) set(tabbar, sy + innerHeight >= full - 1 ? last : fresh ? at(innerHeight - tabbar.offsetHeight / 2) : under(innerHeight - tabbar.offsetHeight, innerHeight, down));
    const over = sy + innerHeight / 2 < full / 2 ? first : last;
    if (root.dataset.over !== over) root.dataset.over = over;
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  onScroll(queue); addEventListener("resize", queue, { passive: true }); update();
  nav.querySelector("[data-to-top]")?.addEventListener("click", () => target.scrollTo({ top: 0 }));

  const btn = nav.querySelector("[data-menu-button]"), menu = nav.querySelector("[data-menu]");
  if (!btn || !menu) return;
  const set = (open) => { btn.setAttribute("aria-expanded", String(open)); nav.toggleAttribute("data-open", open); };
  btn.addEventListener("click", () => set(!nav.hasAttribute("data-open")));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.hasAttribute("data-open")) { set(false); btn.focus(); } });
  menu.addEventListener("click", (e) => { if (e.target.closest("a[href]")) set(false); });
  matchMedia("(width >= 48em)").addEventListener("change", (e) => { if (e.matches) set(false); });
}
