// Special offers stories carousel: timed progress segments, tap/hold/swipe, keyboard & reduced-motion pause.
import { $, $$, focusFrom, onReducedMotion, reducedMotion } from "./dom.js";
import { ioRoot } from "./scroller.js";

const PERIOD_MS = 6500;
const HOLD_MS = 260;

export function initOffers() {
  for (const box of $$("[data-offers]")) {
    const slides = $$("[data-offer]", box);
    const segs = $$("[data-offer-go]", box);
    const count = slides.length;
    if (count < 2) continue;

    const fills = segs.map((seg) => seg.firstElementChild);
    const holdBtn = $("[data-offers-hold]", box);
    const segsRow = $(".deals__segs", box);

    const state = {
      stopped: reducedMotion(),
      focus: false,
      press: false,
      away: true,
      hidden: document.hidden
    };

    let current = 0;
    let elapsed = 0;
    let lastFrame = 0;
    let rafId = 0;
    let activePress = null;
    let lastPointerType = "mouse";

    const isRunning = () => !(state.stopped || state.focus || state.press || state.away || state.hidden);

    const paintSegments = () => {
      fills.forEach((fillEl, idx) => {
        if (!fillEl) return;
        const progress =
          idx < current ? 1 : idx > current ? 0 : state.stopped ? 1 : Math.min(1, elapsed / PERIOD_MS);
        fillEl.style.transform = `scaleX(${progress})`;
      });
    };

    const showSlide = (nextIdx, moveFocus = false) => {
      const idx = (nextIdx + count) % count;
      if (idx !== current) {
        slides.forEach((slide, k) => {
          slide.toggleAttribute("data-off", k !== idx);
          slide.inert = k !== idx;
        });
        segs.forEach((seg, k) => {
          if (k === idx) seg.setAttribute("aria-current", "true");
          else seg.removeAttribute("aria-current");
        });
        current = idx;
      }
      elapsed = 0;
      paintSegments();
      if (moveFocus) focusFrom(segs[idx]);
    };

    const onFrame = (now) => {
      rafId = 0;
      if (!isRunning()) {
        lastFrame = 0;
        paintSegments();
        return;
      }
      elapsed += lastFrame ? Math.min(now - lastFrame, 100) : 0;
      lastFrame = now;
      if (elapsed >= PERIOD_MS) showSlide(current + 1);
      else paintSegments();
      rafId = requestAnimationFrame(onFrame);
    };

    const wake = () => {
      box.setAttribute("aria-live", isRunning() || !state.stopped ? "off" : "polite");
      if (isRunning() && !rafId) {
        lastFrame = 0;
        rafId = requestAnimationFrame(onFrame);
      } else {
        paintSegments();
      }
    };

    const setStopped = (stopped) => {
      state.stopped = stopped;
      if (holdBtn) {
        holdBtn.setAttribute("aria-pressed", String(stopped));
        holdBtn.setAttribute(
          "aria-label",
          stopped ? "Листать предложения автоматически" : "Остановить смену предложений"
        );
      }
      wake();
    };

    holdBtn?.addEventListener("click", () => setStopped(!state.stopped));
    segs.forEach((seg, idx) => seg.addEventListener("click", () => showSlide(idx)));
    segsRow?.addEventListener("keydown", (e) => {
      const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      showSlide(current + dir, true);
    });
    for (const stepBtn of $$("[data-offer-step]", box)) {
      stepBtn.addEventListener("click", () => showSlide(current + Number(stepBtn.dataset.offerStep)));
    }

    box.addEventListener("focusin", (e) => {
      state.focus = e.target.matches(":focus-visible");
      wake();
    });
    box.addEventListener("focusout", (e) => {
      if (!box.contains(e.relatedTarget)) {
        state.focus = false;
        wake();
      }
    });

    new IntersectionObserver(
      ([entry]) => {
        state.away = !entry.isIntersecting;
        wake();
      },
      { root: ioRoot, threshold: 0.5 }
    ).observe(box);

    document.addEventListener("visibilitychange", () => {
      state.hidden = document.hidden;
      wake();
    });
    onReducedMotion((calm) => setStopped(calm));

    box.addEventListener("pointerdown", (e) => {
      lastPointerType = e.pointerType;
      if (activePress || e.button || e.target.closest("a, button")) return;
      if (activePress) clearTimeout(activePress.timer);
      activePress = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        held: false,
        timer: setTimeout(() => {
          if (activePress) {
            activePress.held = true;
            state.press = true;
            wake();
          }
        }, HOLD_MS)
      };
    });

    const releasePress = (e, isTap) => {
      if (!activePress) return;
      if (e && e.pointerId != null && e.pointerId !== activePress.id) return;
      const press = activePress;
      activePress = null;
      clearTimeout(press.timer);
      if (press.held) {
        state.press = false;
        wake();
        return;
      }
      if (!isTap || !e) return;
      const dx = e.clientX - press.x;
      const dy = e.clientY - press.y;
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return;
      if (Math.abs(dx) > 40) {
        showSlide(current + (dx < 0 ? 1 : -1));
        return;
      }
      const rect = box.getBoundingClientRect();
      showSlide(current + (e.clientX - rect.left < rect.width / 3 ? -1 : 1));
    };

    addEventListener("pointerup", (e) => releasePress(e, box.contains(e.target)));
    addEventListener("pointercancel", (e) => releasePress(e, false));
    addEventListener("blur", () => releasePress(null, false));
    box.addEventListener("contextmenu", (e) => {
      if (lastPointerType !== "mouse") e.preventDefault();
    });

    box.setAttribute("data-ready", "");
    setStopped(state.stopped);
  }
}
