// Adaptive navbar/tabbar grounds following the section under them, plus mobile burger menu.
import { y, height, onScroll, target } from "./scroller.js";
import { $, $$, focusFrom } from "./dom.js";

export function initNav() {
  const nav = $("[data-nav]");
  if (!nav) return;

  const tabbar = $("[data-tabbar]");
  const root = document.documentElement;
  const sections = $$("main [data-ground], [data-page] > footer[data-ground], body > footer[data-ground]");
  const firstGround = sections[0]?.dataset.ground || "paper";
  const lastGround = sections.at(-1)?.dataset.ground || "paper";

  const groundAt = (py) => {
    let best = null;
    let smallestHeight = Infinity;
    for (const el of sections) {
      const rect = el.getBoundingClientRect();
      if (rect.top <= py && rect.bottom > py && rect.height < smallestHeight) {
        best = el.dataset.ground;
        smallestHeight = rect.height;
      }
    }
    return best;
  };

  const groundUnder = (top, bottom, scrollingDown) =>
    (scrollingDown ? groundAt(bottom - 0.5) : groundAt(top + 0.5)) || groundAt((top + bottom) / 2);

  const instantTokens = new WeakMap();
  const applyGround = (bar, ground, instant) => {
    if (!ground || bar.dataset.ground === ground) return;
    if (instant) {
      const token = (instantTokens.get(bar) || 0) + 1;
      instantTokens.set(bar, token);
      bar.dataset.instant = "";
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (instantTokens.get(bar) === token) delete bar.dataset.instant;
        })
      );
    }
    bar.dataset.ground = ground;
  };

  let queued = false;
  let lastY = null;
  let scrollingDown = true;

  const update = () => {
    queued = false;
    if (!sections.length) return;
    const scrollY = y();
    const totalHeight = height();
    const jumped = lastY === null || Math.abs(scrollY - lastY) > innerHeight / 2;
    if (lastY !== null && scrollY !== lastY) scrollingDown = scrollY > lastY;
    lastY = scrollY;

    const navGround =
      scrollY <= 0
        ? firstGround
        : jumped
          ? groundAt(nav.offsetHeight / 2)
          : groundUnder(0, nav.offsetHeight, scrollingDown);
    applyGround(nav, navGround, jumped);

    if (tabbar?.offsetHeight) {
      const tabGround =
        scrollY + innerHeight >= totalHeight - 1
          ? lastGround
          : jumped
            ? groundAt(innerHeight - tabbar.offsetHeight / 2)
            : groundUnder(innerHeight - tabbar.offsetHeight, innerHeight, scrollingDown);
      applyGround(tabbar, tabGround, jumped);
    }

    const over = scrollY + innerHeight / 2 < totalHeight / 2 ? firstGround : lastGround;
    if (root.dataset.over !== over) root.dataset.over = over;
  };

  const scheduleUpdate = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  };

  onScroll(scheduleUpdate);
  addEventListener("resize", scheduleUpdate, { passive: true });
  update();

  $("[data-to-top]", nav)?.addEventListener("click", () => target.scrollTo({ top: 0 }));

  const menuBtn = $("[data-menu-button]", nav);
  const menu = $("[data-menu]", nav);
  if (!menuBtn || !menu) return;

  const setOpen = (open) => {
    menuBtn.setAttribute("aria-expanded", String(open));
    nav.toggleAttribute("data-open", open);
  };

  menuBtn.addEventListener("click", () => setOpen(!nav.hasAttribute("data-open")));
  menu.addEventListener("click", (e) => {
    if (e.target.closest("a[href]")) setOpen(false);
  });
  document.addEventListener("click", (e) => {
    if (nav.hasAttribute("data-open") && !nav.contains(e.target)) setOpen(false);
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.hasAttribute("data-open")) {
      setOpen(false);
      focusFrom(menuBtn);
    }
  });
  matchMedia("(width >= 48em)").addEventListener("change", (e) => {
    if (e.matches) setOpen(false);
  });
}
