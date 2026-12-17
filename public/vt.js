// Head script for cross-document View Transitions between product cards/slides and coffee pages.
(() => {
  if (!("onpagereveal" in window)) return;
  const coffee = (url) => { try { return new URL(url).pathname.match(/\/coffee\/([^/]+)\/?$/)?.[1] || null; } catch { return null; } };
  const seen = (el) => {
    if (!el || el.closest(".reel[data-rise] > [data-wait], html[data-enter] .grid[data-rise] > [data-wait]")) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  let clicked = null;
  addEventListener("click", (e) => { clicked = e.target.closest?.("a[href]") || null; }, true);

  function name(slug, on) {
    const stage = document.querySelector("[data-stage]");
    let nm = null, pk = null;
    if (stage) {
      const a = stage.querySelector(".pstage__title"), b = stage.querySelector(".pack--hero");
      nm = seen(a) ? a : null; pk = seen(b) ? b : null;
    } else {
      const own = clicked && coffee(clicked.href) === slug ? clicked.closest("[data-card], .featured__slide") : null;
      const card = own?.matches("[data-card]") ? own : own ? null : [...document.querySelectorAll(`[data-card][data-slug="${CSS.escape(slug)}"]`)].find((c) => seen(c.querySelector(".card__title")));
      if (card) { nm = card.querySelector(".card__title"); const p = card.querySelector(".pack"); pk = seen(p) ? p : null; }
      else { const sl = own || [...document.querySelectorAll(".featured__slide")].find((x) => coffee(x.querySelector(".featured__name a")?.href) === slug && seen(x.querySelector(".featured__name"))); nm = sl?.querySelector(".featured__name") || null; }
    }
    if (nm) nm.style.viewTransitionName = on ? "coffee-name" : "";
    if (pk) pk.style.viewTransitionName = on ? "coffee-pack" : "";
  }

  const scroller = () => (document.documentElement.classList.contains("boxed") && document.querySelector("[data-page]")) || window;
  addEventListener("pageswap", (e) => {
    if (!e.viewTransition) return;
    const to = coffee(e.activation?.entry?.url), here = coffee(location.href), slug = to || here;
    if (!slug || (to && here)) return;
    document.documentElement.dataset.vt = "out";
    name(slug, true);
  });
  addEventListener("pagereveal", (e) => {
    if (!e.viewTransition) return;
    const from = coffee(navigation?.activation?.from?.url), here = coffee(location.href), slug = here || from;
    if (!slug || (from && here)) return;
    if (navigation.activation?.navigationType === "traverse") {
      try { const at = JSON.parse(sessionStorage.getItem("qq-scroll:" + location.pathname + location.search)); if (at) { history.scrollRestoration = "manual"; scroller().scrollTo({ top: at.y, behavior: "instant" }); } } catch { /* ignore */ }
    }
    document.documentElement.dataset.vt = "in";
    name(slug, true);
    e.viewTransition.finished.finally(() => { name(slug, false); delete document.documentElement.dataset.vt; });
  });
  addEventListener("pageshow", () => {
    if (document.documentElement.dataset.vt !== "out") return;
    delete document.documentElement.dataset.vt;
    for (const el of document.querySelectorAll("[style*='view-transition-name']")) el.style.viewTransitionName = "";
  });
})();
