// Scroll restoration across reloads/back-forward and scroll anchoring on viewport width resize.
import { whenLoaded } from "site-kit/runtime/loaded.js";
import { y, to, onScroll, watchSize, box } from "./scroller.js";
import { cssPx } from "./dom.js";
import { STORAGE_KEYS, loadSession, saveSession } from "./storage.js";

export function initScroll() {
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
    const key = () => STORAGE_KEYS.scrollPrefix + location.pathname + location.search;
    const saved = loadSession(key(), {});
    let saveTimer = 0;

    const persistScroll = () => saveSession(key(), { y: y() });
    onScroll(() => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(persistScroll, 150);
    });
    addEventListener("pagehide", persistScroll);

    const navType = performance.getEntriesByType?.("navigation")[0]?.type;
    if (saved && typeof saved.y === "number" && (navType === "reload" || navType === "back_forward") && !location.hash) {
      let userMoved = false;
      const restore = () => to(saved.y);
      restore();

      const ro =
        "ResizeObserver" in window
          ? new ResizeObserver(() => {
              if (!userMoved && Math.abs(y() - saved.y) > 1) restore();
            })
          : null;
      const ac = new AbortController();
      const stopRestoring = () => {
        if (userMoved) return;
        userMoved = true;
        ro?.disconnect();
        ac.abort();
      };

      for (const evt of ["wheel", "touchstart", "keydown", "pointerdown"]) {
        addEventListener(evt, stopRestoring, { once: true, passive: true, signal: ac.signal });
      }
      if (ro) watchSize(ro);
      document.fonts?.ready.then(() => {
        if (!userMoved) restore();
      });
      whenLoaded(() => {
        if (!userMoved) restore();
        setTimeout(stopRestoring, 1500);
      });
    }
  }

  // Keep the visible block anchored across horizontal viewport resizes.
  const anchorLine = () => cssPx("--nav-h", 48) + 1;
  const pageRoot = box || document.body;

  function nearestBlock(el) {
    let cur = el;
    while (cur && cur !== pageRoot && cur !== document.body && (getComputedStyle(cur).display.startsWith("inline") || !cur.offsetHeight)) {
      cur = cur.parentElement;
    }
    return cur;
  }

  let anchor = null;
  let resizingTimer = 0;
  let scrollingTimer = 0;
  let restTimer = 0;
  let prevWidth = innerWidth;

  function captureAnchor() {
    if (resizingTimer || "modal" in document.documentElement.dataset) return;
    const y0 = anchorLine();
    if (y() < 1) {
      anchor = { top: true };
      return;
    }

    for (let py = y0; py < innerHeight * 0.6; py += 24) {
      for (const px of [innerWidth / 2, innerWidth / 4, innerWidth * 0.75]) {
        let el = nearestBlock(document.elementFromPoint(px, py));
        if (!el || el === pageRoot || el === document.body || el.closest(".nav, .tabbar, dialog")) continue;
        while (
          el.parentElement &&
          el.parentElement !== pageRoot &&
          el.parentElement !== document.body &&
          el.parentElement.getBoundingClientRect().top >= y0 - 1
        ) {
          el = el.parentElement;
        }
        const rect = el.getBoundingClientRect();
        if (rect.top >= y0 - 1) {
          anchor = { el, dy: rect.top - y0 };
          return;
        }
      }
    }

    const fallbackEl = nearestBlock(document.elementFromPoint(innerWidth / 2, y0));
    if (fallbackEl && fallbackEl !== pageRoot && fallbackEl !== document.body) {
      const rect = fallbackEl.getBoundingClientRect();
      if (rect.height > 0) anchor = { el: fallbackEl, frac: (y0 - rect.top) / rect.height };
    }
  }

  function applyAnchor() {
    if (!anchor || scrollingTimer) return;
    if (anchor.top) {
      if (y()) to(0);
      return;
    }
    if (!anchor.el.isConnected) return;
    const rect = anchor.el.getBoundingClientRect();
    const y0 = anchorLine();
    const delta = "dy" in anchor ? rect.top - y0 - anchor.dy : rect.top + anchor.frac * rect.height - y0;
    if (Math.abs(delta) >= 1) to(y() + delta);
  }

  onScroll(() => {
    if (resizingTimer) return;
    clearTimeout(scrollingTimer);
    clearTimeout(restTimer);
    scrollingTimer = setTimeout(() => {
      scrollingTimer = 0;
    }, 150);
    restTimer = setTimeout(captureAnchor, 160);
  });

  addEventListener("resize", () => {
    if (innerWidth === prevWidth) return;
    prevWidth = innerWidth;
    applyAnchor();
    requestAnimationFrame(() => {
      applyAnchor();
      requestAnimationFrame(applyAnchor);
    });
    clearTimeout(resizingTimer);
    resizingTimer = setTimeout(() => {
      resizingTimer = 0;
      captureAnchor();
    }, 400);
  });

  whenLoaded(captureAnchor);
  captureAnchor();
}
