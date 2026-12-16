// «Кто мы»: the wall's columns (src/templates/home.mjs wallBlock). Once the wall is seen, every 1.5 s the next
// column of the set the container step shows moves up one cell, left to right: its strip slides up by one card and
// its first card goes to the end, so the column runs as a belt and every cell stays full. The slide is --t-move on
// --ease-out (motion.css). Off screen or in a hidden tab it rests; with «reduce motion» the wall stays as written.
import { ioRoot } from "./scroller.js";

const EVERY = 1500;

export function initWall() {
  const wall = document.querySelector("[data-wall]");
  if (!wall || matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  let k = 0, timer = 0, seen = false;

  function step() {
    const belts = [...wall.querySelectorAll("[data-wall-belt]")].filter((b) => b.offsetParent);   // the shown set
    if (!belts.length) return;
    const strip = belts[k++ % belts.length].firstElementChild;
    const [first, second] = strip.children;
    if (!second || "go" in strip.dataset) return;
    strip.dataset.go = "";
    strip.style.transform = `translateY(${first.offsetTop - second.offsetTop}px)`;
    let done = false;
    const ended = (e) => { if (e.target === strip) settle(); };
    const settle = () => {
      if (done) return;
      done = true;
      strip.removeEventListener("transitionend", ended);
      delete strip.dataset.go;              // no transition for the jump back: the first card goes last, the strip to 0
      strip.append(first);
      strip.style.transform = "";
    };
    strip.addEventListener("transitionend", ended);
    setTimeout(settle, 2000);               // a transition that never ends (a hidden tab) still settles
  }
  const run = () => { if (!timer && seen && !document.hidden) timer = setInterval(step, EVERY); };
  const rest = () => { clearInterval(timer); timer = 0; };

  new IntersectionObserver((list) => { seen = list.some((e) => e.isIntersecting); seen ? run() : rest(); }, { root: ioRoot, threshold: 0.25 }).observe(wall);
  document.addEventListener("visibilitychange", () => (document.hidden ? rest() : run()));
}
