// Head script for cross-document View Transitions between product cards/slides and coffee pages.
(() => {
  if (!("onpagereveal" in window)) return;

  const coffeeSlug = (url) => {
    if (!url) return null;
    try {
      return new URL(url).pathname.match(/\/coffee\/([^/]+)\/?$/)?.[1] || null;
    } catch {
      return null;
    }
  };

  const isVisible = (el) => {
    if (!el || el.closest(".reel[data-rise] > [data-wait], html[data-enter] .grid[data-rise] > [data-wait]")) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };

  let clickedLink = null;
  addEventListener(
    "click",
    (e) => {
      clickedLink = e.target.closest?.("a[href]") || null;
    },
    true
  );

  function clearTransitionNames() {
    for (const el of document.querySelectorAll("[style*='view-transition-name']")) {
      el.style.viewTransitionName = "";
    }
  }

  function applyTransitionNames(slug) {
    const stage = document.querySelector("[data-stage]");
    let titleEl = null;
    let packEl = null;

    if (stage) {
      const stageTitle = stage.querySelector(".pstage__title");
      const stagePack = stage.querySelector(".pack--hero");
      titleEl = isVisible(stageTitle) ? stageTitle : null;
      packEl = isVisible(stagePack) ? stagePack : null;
    } else {
      const clickedHost =
        clickedLink && coffeeSlug(clickedLink.href) === slug
          ? clickedLink.closest("[data-card], .featured__slide")
          : null;
      const clickedCard =
        clickedHost?.matches("[data-card]") && isVisible(clickedHost.querySelector(".card__title"))
          ? clickedHost
          : null;
      const card =
        clickedCard ||
        (clickedHost
          ? null
          : [...document.querySelectorAll(`[data-card][data-slug="${CSS.escape(slug)}"]`)].find((c) =>
              isVisible(c.querySelector(".card__title"))
            ));

      if (card) {
        titleEl = card.querySelector(".card__title");
        const pack = card.querySelector(".pack");
        packEl = isVisible(pack) ? pack : null;
      } else {
        const slide =
          (clickedHost?.matches(".featured__slide") && isVisible(clickedHost.querySelector(".featured__name"))
            ? clickedHost
            : null) ||
          [...document.querySelectorAll(".featured__slide")].find(
            (s) => coffeeSlug(s.querySelector(".featured__name a")?.href) === slug && isVisible(s.querySelector(".featured__name"))
          );
        titleEl = slide?.querySelector(".featured__name") || null;
      }
    }

    if (titleEl) titleEl.style.viewTransitionName = "coffee-name";
    if (packEl) packEl.style.viewTransitionName = "coffee-pack";
  }

  const scroller = () =>
    (document.documentElement.classList.contains("boxed") && document.querySelector("[data-page]")) || window;

  addEventListener("pageswap", (e) => {
    if (!e.viewTransition) return;
    const to = coffeeSlug(e.activation?.entry?.url);
    const here = coffeeSlug(location.href);
    const slug = to || here;
    if (!slug || (to && here)) return;
    document.documentElement.dataset.vt = "out";
    applyTransitionNames(slug);
  });

  addEventListener("pagereveal", (e) => {
    if (!e.viewTransition) return;
    const activation = window.navigation?.activation;
    const from = coffeeSlug(activation?.from?.url);
    const here = coffeeSlug(location.href);
    const slug = here || from;
    if (!slug || (from && here)) return;

    if (activation?.navigationType === "traverse") {
      try {
        const saved = JSON.parse(sessionStorage.getItem("qq-scroll:" + location.pathname + location.search));
        if (saved && typeof saved.y === "number") {
          history.scrollRestoration = "manual";
          scroller().scrollTo({ top: saved.y, behavior: "instant" });
        }
      } catch {
        // Ignore unavailable sessionStorage.
      }
    }

    document.documentElement.dataset.vt = "in";
    applyTransitionNames(slug);
    e.viewTransition.finished.finally(() => {
      clearTransitionNames();
      delete document.documentElement.dataset.vt;
    });
  });

  addEventListener("pageshow", () => {
    if (document.documentElement.dataset.vt !== "out") return;
    delete document.documentElement.dataset.vt;
    clearTransitionNames();
  });
})();
