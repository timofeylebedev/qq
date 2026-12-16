// The special offers as stories (Tim, 15 Dec: option E «Истории» of the offers canvas; home.mjs promo): each offer
// fills the box in turn, and the segment of the current one fills as its time runs. A tap on the right two thirds of
// the box goes on, on the left third back; a finger (or the mouse's button) held down holds it; a swipe turns it.
// From L the arrows in its corner turn it. A mouse resting over the box no longer holds it (Tim, 16 Dec: the line
// «sometimes stops»; as the business hero's quotes, PR #54). It holds while keyboard focus is inside it, while it is
// off the screen and while the tab is hidden; the pause stops it for good, and with «reduce motion» it never turns by
// itself (WCAG 2.2.2). The segments are buttons: one opens its offer, ← → move between them.
import { ioRoot } from "./scroller.js";
import { focusFrom } from "./focus.js";

const PERIOD = 6500;   // ms an offer stays
const HOLD = 260;      // ms a press must last to hold rather than tap

export function initOffers() {
  for (const box of document.querySelectorAll("[data-offers]")) offers(box);
}

function offers(box) {
  const slides = [...box.querySelectorAll("[data-offer]")], segs = [...box.querySelectorAll("[data-offer-go]")];
  const n = slides.length; if (n < 2) return;
  const fills = segs.map((s) => s.firstElementChild);
  const hold = box.querySelector("[data-offers-hold]");
  const state = { stopped: matchMedia("(prefers-reduced-motion: reduce)").matches, focus: false, press: false, away: true, hidden: document.hidden };
  let cur = 0, t = 0, last = 0, raf = 0;
  const running = () => !(state.stopped || state.focus || state.press || state.away || state.hidden);

  function paint() {
    fills.forEach((f, k) => { f.style.transform = `scaleX(${k < cur ? 1 : k > cur ? 0 : state.stopped ? 1 : Math.min(1, t / PERIOD)})`; });
  }
  function show(i, { focus = false } = {}) {
    i = (i + n) % n;
    if (i !== cur) {
      slides.forEach((s, k) => { s.toggleAttribute("data-off", k !== i); s.inert = k !== i; });
      segs.forEach((s, k) => s.toggleAttribute("aria-current", k === i));
      cur = i;
    }
    t = 0; paint();
    if (focus) focusFrom(segs[i]);
  }
  function frame(now) {
    raf = 0;
    if (!running()) { last = 0; paint(); return; }
    t += last ? Math.min(now - last, 100) : 0; last = now;
    if (t >= PERIOD) show(cur + 1); else paint();
    raf = requestAnimationFrame(frame);
  }
  function wake() {
    box.setAttribute("aria-live", running() || !state.stopped ? "off" : "polite");
    if (running() && !raf) { last = 0; raf = requestAnimationFrame(frame); } else paint();
  }
  function stop(v) {
    state.stopped = v;
    hold.setAttribute("aria-pressed", v);
    hold.setAttribute("aria-label", v ? "Листать предложения автоматически" : "Остановить смену предложений");
    wake();
  }

  hold.addEventListener("click", () => stop(!state.stopped));
  segs.forEach((s, i) => s.addEventListener("click", () => show(i)));
  box.querySelector(".deals__segs").addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); show(cur + d, { focus: true }); }
  });
  for (const b of box.querySelectorAll("[data-offer-step]")) b.addEventListener("click", () => show(cur + Number(b.dataset.offerStep)));

  // what holds it
  box.addEventListener("focusin", (e) => { state.focus = e.target.matches(":focus-visible"); wake(); });
  box.addEventListener("focusout", (e) => { if (!box.contains(e.relatedTarget)) { state.focus = false; wake(); } });
  new IntersectionObserver(([e]) => { state.away = !e.isIntersecting; wake(); }, { root: ioRoot, threshold: 0.5 }).observe(box);
  document.addEventListener("visibilitychange", () => { state.hidden = document.hidden; wake(); });

  // a press on the picture: held, it holds; short, a tap (left third back, the rest on) or a swipe
  let press = null, lastType = "mouse";
  box.addEventListener("pointerdown", (e) => {
    lastType = e.pointerType;
    if (e.button || e.target.closest("a, button")) return;
    press = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { if (press) { press.held = true; state.press = true; wake(); } }, HOLD) };
  });
  function release(e, tap) {
    if (!press) return;
    const p = press; press = null; clearTimeout(p.timer);
    if (p.held) { state.press = false; wake(); return; }
    if (!tap) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return;   // the page was scrolled
    if (Math.abs(dx) > 40) return show(cur + (dx < 0 ? 1 : -1));
    const r = box.getBoundingClientRect();
    show(cur + (e.clientX - r.left < r.width / 3 ? -1 : 1));
  }
  // a press let go anywhere ends here, also off the box (let go outside it, a held press used to hold it for good)
  addEventListener("pointerup", (e) => release(e, box.contains(e.target)));
  addEventListener("pointercancel", (e) => release(e, false));
  addEventListener("blur", () => release(null, false));
  box.addEventListener("contextmenu", (e) => { if (lastType !== "mouse") e.preventDefault(); });   // a long press is a hold, not the image menu

  box.setAttribute("data-ready", "");
  stop(state.stopped);
}
