// Horizontal snap sliders, new-arrival text clamping, and card entrance animations (reel & catalog grid).
import { ioRoot } from "./scroller.js";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function initSliders() {
  for (const track of document.querySelectorAll("[data-slider]")) {
    const name = track.dataset.slider, items = () => [...track.children], prev = document.querySelector(`[data-prev="${name}"]`), next = document.querySelector(`[data-next="${name}"]`), dots = [...(track.closest("section")?.querySelectorAll("[data-go]") || [])];
    const step = () => { const [a, b] = items(); return b ? b.offsetLeft - a.offsetLeft : track.clientWidth; }, behavior = calm() ? "instant" : "smooth";
    prev?.addEventListener("click", () => prev.getAttribute("aria-disabled") === "true" || track.scrollBy({ left: -step(), behavior }));
    next?.addEventListener("click", () => next.getAttribute("aria-disabled") === "true" || track.scrollBy({ left: step(), behavior }));
    dots.forEach((d) => d.addEventListener("click", () => track.scrollTo({ left: items()[+d.dataset.go].offsetLeft - items()[0].offsetLeft, behavior })));
    const sync = () => {
      prev?.setAttribute("aria-disabled", String(track.scrollLeft <= 2));
      next?.setAttribute("aria-disabled", String(track.scrollLeft >= track.scrollWidth - track.clientWidth - 2));
      const i = Math.round(track.scrollLeft / step()); dots.forEach((d, j) => d.setAttribute("aria-current", String(i === j)));
    };
    let raf = 0; track.addEventListener("scroll", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(sync); }, { passive: true });
    new ResizeObserver(sync).observe(track); sync();
    if (track.classList.contains("reel")) riseReel(track);
  }
  for (const box of document.querySelectorAll(".featured__text")) {
    const about = box.querySelector(".featured__about"), nm = box.querySelector(".featured__name"), facts = box.querySelector(".featured__facts");
    new ResizeObserver(() => {
      if (getComputedStyle(box).aspectRatio === "auto") return about.style.removeProperty("--lines");
      const cs = getComputedStyle(box), room = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - facts.offsetHeight - (parseFloat(cs.rowGap) || 0) - nm.offsetHeight - (parseFloat(getComputedStyle(nm.parentElement).rowGap) || 0);
      about.style.setProperty("--lines", String(Math.max(1, Math.min(8, Math.floor(room / parseFloat(getComputedStyle(about).lineHeight))))));
    }).observe(box);
  }
}

function riseReel(track) {
  if (calm() || !("IntersectionObserver" in window)) return;
  const cards = [...track.children], nav = performance.getEntriesByType?.("navigation")[0]?.type, box = track.getBoundingClientRect();
  const back = (nav === "reload" || nav === "back_forward" || document.documentElement.dataset.vt === "in") && box.bottom > 0 && box.top < innerHeight;
  const per = () => parseFloat(getComputedStyle(track).getPropertyValue("--per")) || 1, seen = new WeakMap();
  let shown = back, side = null; track.dataset.rise = "";
  cards.forEach((c, i) => { if (!back || i >= Math.round(per())) c.dataset.wait = ""; });
  const up = (c, d = 0) => { if ("wait" in c.dataset) { c.style.transitionDelay = `${d}ms`; delete c.dataset.wait; } };
  const down = (c) => { if (!("wait" in c.dataset)) { c.style.transitionDelay = "0ms"; c.dataset.wait = "out"; } };
  const watch = () => {
    side?.disconnect();
    side = new IntersectionObserver((list) => {
      if (!shown) return; const few = per() < 2;
      for (const e of list) { const c = e.target, now = e.isIntersecting ? e.intersectionRatio : 0, was = seen.get(c) ?? now; seen.set(c, now); few ? (now > 0 ? up : down)(c) : now >= 0.98 ? up(c) : now < was ? down(c) : now >= 0.5 && up(c); }
    }, { root: track, threshold: [0, 0.5, 0.98, 1] });
    if (shown) for (const c of cards) side.observe(c);
  };
  new ResizeObserver(watch).observe(document.documentElement);
  const page = new IntersectionObserver((list) => {
    if (!list.some((e) => e.isIntersecting)) return; page.disconnect(); shown = true;
    const b = track.getBoundingClientRect();
    cards.filter((c) => { const r = c.getBoundingClientRect(), inn = Math.min(r.right, b.right) - Math.max(r.left, b.left); return inn >= r.width / 2 || (inn > 0 && per() < 2); }).forEach((c, i) => up(c, i * 90));
    watch();
  }, { threshold: 0.2 });
  back ? watch() : page.observe(track);
}

export function riseGrid(grid) {
  const cards = [...grid.children];
  if (calm() || !document.documentElement.hasAttribute("data-enter") || !("IntersectionObserver" in window)) { for (const c of cards) delete c.dataset.wait; return { deal() {} }; }
  grid.dataset.dealing = "";
  let queue = [], timer = 0, last = 0;
  const flush = () => {
    timer = 0; const now = performance.now(), start = Math.max(0, last - now);
    queue.sort((a, b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return p.top - q.top || p.left - q.left; })
      .forEach((c, i) => { const d = start + i * 90; c.style.transitionDelay = `${d}ms`; delete c.dataset.wait; last = now + d + 90; });
    queue = [];
  };
  const io = new IntersectionObserver((list) => {
    for (const e of list) if (e.isIntersecting && "wait" in e.target.dataset) { queue.push(e.target); io.unobserve(e.target); }
    if (queue.length && !timer) timer = requestAnimationFrame(flush);
  }, { root: ioRoot, rootMargin: "0px 0px -8% 0px" });
  for (const c of cards) if ("wait" in c.dataset) io.observe(c);
  return { deal() { for (const c of cards) if (!c.hasAttribute("data-out")) { c.style.transitionDelay = "0ms"; c.dataset.wait = ""; io.unobserve(c); io.observe(c); } last = 0; } };
}
