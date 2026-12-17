// Special offers stories carousel: timed progress segments, tap/hold/swipe, keyboard & reduced-motion pause.
import { ioRoot } from "./scroller.js";
import { focusFrom } from "./ui.js";

const PERIOD = 6500, HOLD = 260;

export function initOffers() {
  for (const box of document.querySelectorAll("[data-offers]")) {
    const slides = [...box.querySelectorAll("[data-offer]")], segs = [...box.querySelectorAll("[data-offer-go]")], n = slides.length;
    if (n < 2) continue;
    const fills = segs.map((s) => s.firstElementChild), hold = box.querySelector("[data-offers-hold]");
    const st = { stopped: matchMedia("(prefers-reduced-motion: reduce)").matches, focus: false, press: false, away: true, hidden: document.hidden };
    let cur = 0, t = 0, last = 0, raf = 0, press = null, lastType = "mouse";
    const running = () => !(st.stopped || st.focus || st.press || st.away || st.hidden);
    const paint = () => fills.forEach((f, k) => { f.style.transform = `scaleX(${k < cur ? 1 : k > cur ? 0 : st.stopped ? 1 : Math.min(1, t / PERIOD)})`; });
    const show = (i, focus = false) => {
      i = (i + n) % n;
      if (i !== cur) {
        slides.forEach((s, k) => { s.toggleAttribute("data-off", k !== i); s.inert = k !== i; });
        segs.forEach((s, k) => s.toggleAttribute("aria-current", k === i));
        cur = i;
      }
      t = 0; paint(); if (focus) focusFrom(segs[i]);
    };
    const frame = (now) => {
      raf = 0; if (!running()) { last = 0; paint(); return; }
      t += last ? Math.min(now - last, 100) : 0; last = now;
      t >= PERIOD ? show(cur + 1) : paint();
      raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      box.setAttribute("aria-live", running() || !st.stopped ? "off" : "polite");
      running() && !raf ? ((last = 0), (raf = requestAnimationFrame(frame))) : paint();
    };
    const stop = (v) => {
      st.stopped = v; hold.setAttribute("aria-pressed", v);
      hold.setAttribute("aria-label", v ? "Листать предложения автоматически" : "Остановить смену предложений");
      wake();
    };

    hold.addEventListener("click", () => stop(!st.stopped));
    segs.forEach((s, i) => s.addEventListener("click", () => show(i)));
    box.querySelector(".deals__segs").addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); show(cur + d, true); } });
    for (const b of box.querySelectorAll("[data-offer-step]")) b.addEventListener("click", () => show(cur + +b.dataset.offerStep));
    box.addEventListener("focusin", (e) => { st.focus = e.target.matches(":focus-visible"); wake(); });
    box.addEventListener("focusout", (e) => { if (!box.contains(e.relatedTarget)) { st.focus = false; wake(); } });
    new IntersectionObserver(([e]) => { st.away = !e.isIntersecting; wake(); }, { root: ioRoot, threshold: 0.5 }).observe(box);
    document.addEventListener("visibilitychange", () => { st.hidden = document.hidden; wake(); });

    box.addEventListener("pointerdown", (e) => {
      lastType = e.pointerType; if (e.button || e.target.closest("a, button")) return;
      press = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { if (press) { press.held = true; st.press = true; wake(); } }, HOLD) };
    });
    const release = (e, tap) => {
      if (!press) return;
      const p = press; press = null; clearTimeout(p.timer);
      if (p.held) { st.press = false; wake(); return; }
      if (!tap) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return;
      if (Math.abs(dx) > 40) return show(cur + (dx < 0 ? 1 : -1));
      const r = box.getBoundingClientRect();
      show(cur + (e.clientX - r.left < r.width / 3 ? -1 : 1));
    };
    addEventListener("pointerup", (e) => release(e, box.contains(e.target)));
    addEventListener("pointercancel", (e) => release(e, false));
    addEventListener("blur", () => release(null, false));
    box.addEventListener("contextmenu", (e) => { if (lastType !== "mouse") e.preventDefault(); });
    box.setAttribute("data-ready", ""); stop(st.stopped);
  }
}
