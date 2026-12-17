// Scroll restoration across reloads/back-forward and scroll anchoring on viewport width resize.
import { whenLoaded } from "site-kit/runtime/loaded.js";
import { y, to, onScroll, watchSize, box } from "./scroller.js";

export function initScroll() {
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
    const key = () => "qq-scroll:" + location.pathname + location.search;
    let saved = null, t = 0;
    try { saved = JSON.parse(sessionStorage.getItem(key())); } catch {}
    const save = () => { try { sessionStorage.setItem(key(), JSON.stringify({ y: y() })); } catch {} };
    onScroll(() => { clearTimeout(t); t = setTimeout(save, 150); });
    addEventListener("pagehide", save);
    const nav = performance.getEntriesByType?.("navigation")[0]?.type;
    if (saved && (nav === "reload" || nav === "back_forward") && !location.hash) {
      let mine = false; const go = () => to(saved.y); go();
      const ro = "ResizeObserver" in window ? new ResizeObserver(() => { if (!mine && Math.abs(y() - saved.y) > 1) go(); }) : null;
      const stop = () => { mine = true; ro?.disconnect(); };
      for (const e of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(e, stop, { once: true, passive: true });
      if (ro) watchSize(ro);
      document.fonts?.ready.then(() => { if (!mine) go(); });
      whenLoaded(() => { if (!mine) go(); setTimeout(stop, 1500); });
    }
  }

  // Keep visible block anchored on horizontal viewport resize
  const line = () => (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 48) + 1;
  const top = box || document.body;
  const block = (el) => { while (el && el !== top && el !== document.body && (getComputedStyle(el).display.startsWith("inline") || !el.offsetHeight)) el = el.parentElement; return el; };
  let anchor = null, resizing = 0, scrolling = 0, rest = 0, width = innerWidth;
  const pick = () => {
    if (resizing || "modal" in document.documentElement.dataset) return;
    const y0 = line();
    if (y() < 1) { anchor = { top: true }; return; }
    for (let py = y0; py < innerHeight * 0.6; py += 24) for (const x of [innerWidth / 2, innerWidth / 4, innerWidth * 0.75]) {
      let el = block(document.elementFromPoint(x, py));
      if (!el || el === top || el === document.body || el.closest(".nav, .tabbar, dialog")) continue;
      while (el.parentElement && el.parentElement !== top && el.parentElement !== document.body && el.parentElement.getBoundingClientRect().top >= y0 - 1) el = el.parentElement;
      const r = el.getBoundingClientRect();
      if (r.top >= y0 - 1) { anchor = { el, dy: r.top - y0 }; return; }
    }
    const el = block(document.elementFromPoint(innerWidth / 2, y0));
    if (el && el !== top && el !== document.body) { const r = el.getBoundingClientRect(); anchor = { el, f: (y0 - r.top) / r.height }; }
  };
  const put = () => {
    if (!anchor || scrolling) return;
    if (anchor.top) { if (y()) to(0); return; }
    if (!anchor.el.isConnected) return;
    const r = anchor.el.getBoundingClientRect(), y0 = line(), d = "dy" in anchor ? r.top - y0 - anchor.dy : r.top + anchor.f * r.height - y0;
    if (Math.abs(d) >= 1) to(y() + d);
  };
  onScroll(() => { if (resizing) return; clearTimeout(scrolling); clearTimeout(rest); scrolling = setTimeout(() => { scrolling = 0; }, 150); rest = setTimeout(pick, 160); });
  addEventListener("resize", () => {
    if (innerWidth === width) return; width = innerWidth;
    put(); requestAnimationFrame(() => { put(); requestAnimationFrame(put); });
    clearTimeout(resizing); resizing = setTimeout(() => { resizing = 0; pick(); }, 400);
  });
  whenLoaded(pick); pick();
}
