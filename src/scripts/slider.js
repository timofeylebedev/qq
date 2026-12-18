// Horizontal snap sliders, new-arrival text clamping, and reel entrance animations.
import { $, $$, reducedMotion } from "./dom.js";

const scrollBehavior = () => (reducedMotion() ? "instant" : "smooth");

export function initSliders() {
  for (const track of $$("[data-slider]")) {
    const name = track.dataset.slider;
    const items = () => [...track.children];
    const prevBtn = $(`[data-prev="${CSS.escape(name)}"]`);
    const nextBtn = $(`[data-next="${CSS.escape(name)}"]`);
    const dots = $$(`[data-go]`, track.closest("section") || document);

    const stepWidth = () => {
      const [first, second] = items();
      const gap = second ? second.offsetLeft - first.offsetLeft : track.clientWidth;
      return gap > 0 ? gap : track.clientWidth;
    };

    prevBtn?.addEventListener("click", () => {
      if (prevBtn.getAttribute("aria-disabled") !== "true") {
        track.scrollBy({ left: -stepWidth(), behavior: scrollBehavior() });
      }
    });
    nextBtn?.addEventListener("click", () => {
      if (nextBtn.getAttribute("aria-disabled") !== "true") {
        track.scrollBy({ left: stepWidth(), behavior: scrollBehavior() });
      }
    });
    for (const dot of dots) {
      dot.addEventListener("click", () => {
        const list = items();
        const target = list[Number(dot.dataset.go)];
        if (!target || !list[0]) return;
        track.scrollTo({ left: target.offsetLeft - list[0].offsetLeft, behavior: scrollBehavior() });
      });
    }

    const syncControls = () => {
      prevBtn?.setAttribute("aria-disabled", String(track.scrollLeft <= 2));
      nextBtn?.setAttribute("aria-disabled", String(track.scrollLeft >= track.scrollWidth - track.clientWidth - 2));
      const step = stepWidth();
      const idx = step > 0 ? Math.round(track.scrollLeft / step) : 0;
      dots.forEach((dot, j) => dot.setAttribute("aria-current", String(idx === j)));
    };

    let rafId = 0;
    track.addEventListener(
      "scroll",
      () => {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(syncControls);
      },
      { passive: true }
    );
    new ResizeObserver(syncControls).observe(track);
    syncControls();

    if (track.classList.contains("reel")) initReelEntrance(track);
  }

  for (const box of $$(".featured__text")) {
    const about = $(".featured__about", box);
    const title = $(".featured__name", box);
    const facts = $(".featured__facts", box);
    if (!about || !title || !facts) continue;

    new ResizeObserver(() => {
      if (getComputedStyle(box).aspectRatio === "auto") {
        about.style.removeProperty("--lines");
        return;
      }
      const cs = getComputedStyle(box);
      const aboutCs = getComputedStyle(about);
      const lineHeight = parseFloat(aboutCs.lineHeight) || parseFloat(aboutCs.fontSize) * 1.4;
      if (!lineHeight) return;
      const available =
        box.clientHeight -
        parseFloat(cs.paddingTop) -
        parseFloat(cs.paddingBottom) -
        facts.offsetHeight -
        (parseFloat(cs.rowGap) || 0) -
        title.offsetHeight -
        (parseFloat(getComputedStyle(title.parentElement).rowGap) || 0);
      const lines = Math.max(1, Math.min(8, Math.floor(available / lineHeight)));
      about.style.setProperty("--lines", String(lines));
    }).observe(box);
  }
}

function initReelEntrance(track) {
  if (reducedMotion() || !("IntersectionObserver" in window)) return;

  const cards = [...track.children];
  const navType = performance.getEntriesByType?.("navigation")[0]?.type;
  const trackRect = track.getBoundingClientRect();
  const skipInitial =
    (navType === "reload" || navType === "back_forward" || document.documentElement.dataset.vt === "in") &&
    trackRect.bottom > 0 &&
    trackRect.top < innerHeight;

  const visiblePerRow = () => parseFloat(getComputedStyle(track).getPropertyValue("--per")) || 1;
  const ratios = new WeakMap();
  let revealed = skipInitial;
  let sideObserver = null;
  let lastWidth = track.clientWidth;

  track.dataset.rise = "";
  cards.forEach((card, idx) => {
    if (!skipInitial || idx >= Math.round(visiblePerRow())) card.dataset.wait = "";
  });

  const revealCard = (card, delayMs = 0) => {
    if ("wait" in card.dataset) {
      card.style.transitionDelay = `${delayMs}ms`;
      delete card.dataset.wait;
    }
  };
  const hideCard = (card) => {
    if (!("wait" in card.dataset)) {
      card.style.transitionDelay = "0ms";
      card.dataset.wait = "out";
    }
  };

  const watchSideways = () => {
    sideObserver?.disconnect();
    sideObserver = new IntersectionObserver(
      (entries) => {
        if (!revealed) return;
        const singleCard = visiblePerRow() < 2;
        for (const entry of entries) {
          const card = entry.target;
          const now = entry.isIntersecting ? entry.intersectionRatio : 0;
          const prev = ratios.get(card) ?? now;
          ratios.set(card, now);
          if (singleCard) {
            if (now > 0) revealCard(card);
            else hideCard(card);
          } else if (now >= 0.98) {
            revealCard(card);
          } else if (now < prev) {
            hideCard(card);
          } else if (now >= 0.5) {
            revealCard(card);
          }
        }
      },
      { root: track, threshold: [0, 0.5, 0.98, 1] }
    );
    if (revealed) {
      for (const card of cards) sideObserver.observe(card);
    }
  };

  new ResizeObserver(() => {
    if (track.clientWidth === lastWidth) return;
    lastWidth = track.clientWidth;
    watchSideways();
  }).observe(track);

  if (skipInitial) {
    watchSideways();
    return;
  }

  const pageObserver = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      pageObserver.disconnect();
      revealed = true;
      const bounds = track.getBoundingClientRect();
      cards
        .filter((card) => {
          const r = card.getBoundingClientRect();
          const overlap = Math.min(r.right, bounds.right) - Math.max(r.left, bounds.left);
          return overlap >= r.width / 2 || (overlap > 0 && visiblePerRow() < 2);
        })
        .forEach((card, idx) => revealCard(card, idx * 90));
      watchSideways();
    },
    { threshold: 0.2 }
  );
  pageObserver.observe(track);
}
