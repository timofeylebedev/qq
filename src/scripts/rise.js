// Catalog grid staggered card entrance animation as cards scroll into view.
import { reducedMotion } from "./dom.js";
import { ioRoot } from "./scroller.js";

/** Stagger catalog grid cards in reading order as they enter the viewport. */
export function riseGrid(grid) {
  const cards = [...grid.children];
  if (reducedMotion() || !document.documentElement.hasAttribute("data-enter") || !("IntersectionObserver" in window)) {
    for (const card of cards) delete card.dataset.wait;
    return { deal() {} };
  }

  grid.dataset.dealing = "";
  let queue = [];
  let rafId = 0;
  let lastEnd = 0;

  const flush = () => {
    rafId = 0;
    const now = performance.now();
    const startOffset = Math.max(0, lastEnd - now);
    queue
      .sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return ra.top - rb.top || ra.left - rb.left;
      })
      .forEach((card, idx) => {
        const delay = startOffset + idx * 90;
        card.style.transitionDelay = `${delay}ms`;
        delete card.dataset.wait;
        lastEnd = now + delay + 90;
      });
    queue = [];
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && "wait" in entry.target.dataset) {
          queue.push(entry.target);
          io.unobserve(entry.target);
        }
      }
      if (queue.length && !rafId) rafId = requestAnimationFrame(flush);
    },
    { root: ioRoot, rootMargin: "0px 0px -8% 0px" }
  );

  for (const card of cards) {
    if ("wait" in card.dataset) io.observe(card);
  }

  return {
    deal() {
      cancelAnimationFrame(rafId);
      rafId = 0;
      queue = [];
      lastEnd = 0;
      for (const card of cards) {
        if (!card.hasAttribute("data-out")) {
          card.style.transitionDelay = "0ms";
          card.dataset.wait = "";
          io.unobserve(card);
          io.observe(card);
        }
      }
    }
  };
}
