// «Кто мы»: the wall (src/templates/home.mjs wallBlock). Once the wall is seen, every two seconds one photo cell (never
// the same twice in a row, never all at once) turns over to the next photo of the pool that is not on the wall: the
// new layer rises from the cell's foot over the old one, which is then removed. The photos not on the wall wait in
// the block's <template>, so their pictures load only when one is turned in. Off-screen or in a hidden tab it rests;
// with «reduce motion» the wall stays as written.
import { ioRoot } from "./scroller.js";

const EVERY = 2000;

export function initWall() {
  const grid = document.querySelector("[data-wall]");
  const pool = grid?.parentElement.querySelector("[data-wall-pool]");
  if (!grid || !pool || matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  const cells = [...grid.querySelectorAll("[data-wall-cell]")];
  // the photos waiting their turn: first the pool's, then each one taken off the wall goes to the back
  const waiting = [...pool.content.children];
  let last = null, timer = 0, seen = false;

  function turn() {
    if (!waiting.length) return;
    const free = cells.filter((c) => c !== last && c.offsetParent);
    const cell = free[Math.floor(Math.random() * free.length)];
    if (!cell) return;
    const incoming = waiting.shift();
    const old = cell.lastElementChild;
    incoming.dataset.in = "";
    cell.append(incoming);
    incoming.getBoundingClientRect();            // the closed state first, so the rise is drawn
    incoming.dataset.in = "on";
    last = cell;
    incoming.addEventListener("transitionend", function done(e) {
      if (e.target !== incoming || e.propertyName !== "clip-path") return;
      incoming.removeEventListener("transitionend", done);
      if (old && old !== incoming) { old.remove(); delete old.dataset.in; waiting.push(old); }
    });
  }
  const run = () => { if (!timer && seen && !document.hidden) timer = setInterval(turn, EVERY); };
  const rest = () => { clearInterval(timer); timer = 0; };

  new IntersectionObserver((list) => { seen = list.some((e) => e.isIntersecting); seen ? run() : rest(); }, { root: ioRoot, threshold: 0.25 }).observe(grid);
  document.addEventListener("visibilitychange", () => (document.hidden ? rest() : run()));
}
