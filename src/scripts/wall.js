// "Кто мы" photo wall columns stepping upward one by one (lazy-loaded on home page).
import { $, $$, onReducedMotion, reducedMotion } from "./dom.js";
import { ioRoot } from "./scroller.js";

export function initWall() {
  const wall = $("[data-wall]");
  if (!wall || !("IntersectionObserver" in window)) return;

  let columnIdx = 0;
  let timer = 0;
  let inView = false;

  const step = () => {
    if (reducedMotion()) return;
    const visibleBelts = $$("[data-wall-belt]", wall).filter((belt) => belt.offsetParent);
    const strip = visibleBelts.length ? visibleBelts[columnIdx++ % visibleBelts.length].firstElementChild : null;
    const [first, second] = strip ? strip.children : [];
    if (!second || "go" in strip.dataset) return;

    strip.dataset.go = "";
    strip.style.transform = `translateY(${first.offsetTop - second.offsetTop}px)`;

    let settled = false;
    let fallbackTimer = 0;
    const settle = () => {
      if (settled) return;
      settled = true;
      clearTimeout(fallbackTimer);
      strip.removeEventListener("transitionend", onEnd);
      delete strip.dataset.go;
      strip.append(first);
      strip.style.transform = "";
    };
    const onEnd = (e) => {
      if (e.target === strip) settle();
    };
    strip.addEventListener("transitionend", onEnd);
    fallbackTimer = setTimeout(settle, 2000);
  };

  const sync = () => {
    const active = inView && !document.hidden && !reducedMotion();
    if (active && !timer) timer = setInterval(step, 1500);
    else if (!active && timer) {
      clearInterval(timer);
      timer = 0;
    }
  };

  new IntersectionObserver(
    (entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      sync();
    },
    { root: ioRoot, threshold: 0.25 }
  ).observe(wall);

  document.addEventListener("visibilitychange", sync);
  onReducedMotion(sync);
}
