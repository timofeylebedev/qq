// Roast schedule countdown DOM ticker (lazy-loaded on pages with [data-roast]).
import { $, $$ } from "./dom.js";
import { formatRoastState } from "./roast-schedule.js";
import { ioRoot } from "./scroller.js";

export { nextRoast } from "./roast-schedule.js";

function updateDigitsSvg(svg, text) {
  const litTable = (svg.dataset.lit || "").split(" ");
  const cells = $$("[data-cell]", svg);
  let cellIdx = 0;
  for (const ch of text) {
    if (ch === ":" || !cells[cellIdx]) continue;
    const activeSegs = litTable[Number(ch)] || "";
    for (const seg of cells[cellIdx++].children) {
      seg.classList.toggle("on", activeSegs.includes(seg.dataset.s));
    }
  }
  for (const colon of $$("[data-colon]", svg)) colon.classList.add("on");
}

export function initRoast() {
  for (const host of $$("[data-roast]")) {
    let cfg;
    try {
      cfg = JSON.parse(host.dataset.roast);
    } catch {
      continue;
    }

    const dayEl = $("[data-roast-day]", host);
    const clockEl = $("[data-roast-clock]", host);
    const dateEl = $("[data-roast-date]", host);
    const sayEl = $("[data-roast-say]", host);
    const countEl = $("[data-roast-count]", host);
    const hoursEl = $("[data-roast-hours]", host);
    const shipEl = $("[data-ship-date]", host);
    const inEl = $("[data-roast-in]", host);
    const digitsSvg = $("svg.digits", host);

    const tick = () => {
      const state = formatRoastState(cfg);
      if (dayEl) dayEl.textContent = state.day;
      if (clockEl) clockEl.textContent = state.clock;
      if (countEl) countEl.textContent = state.far && dateEl ? "" : state.countdownText;
      if (digitsSvg) {
        updateDigitsSvg(digitsSvg, state.countdownText);
        digitsSvg.toggleAttribute("hidden", state.far && !!dateEl);
      }
      if (dateEl) {
        dateEl.hidden = !state.far;
        if (state.far) {
          dateEl.textContent = state.dateLabel;
          dateEl.style.setProperty("--n", String(state.dateLabel.length));
        }
        if (sayEl) sayEl.textContent = state.sayText;
      }
      if (hoursEl) hoursEl.textContent = state.hoursText;
      if (inEl) inEl.textContent = state.inText;
      if (shipEl) shipEl.textContent = state.shipText;
    };

    const intervalMs = countEl ? 1000 : 60000;
    let timer = 0;
    let inView = true;

    const syncTimer = () => {
      const shouldRun = inView && !document.hidden;
      if (shouldRun && !timer) {
        tick();
        timer = setInterval(tick, intervalMs);
      } else if (!shouldRun && timer) {
        clearInterval(timer);
        timer = 0;
      }
    };

    tick();
    if ("IntersectionObserver" in window && countEl) {
      new IntersectionObserver(
        (entries) => {
          inView = entries.some((entry) => entry.isIntersecting);
          syncTimer();
        },
        { root: ioRoot }
      ).observe(host);
    } else {
      syncTimer();
    }
    document.addEventListener("visibilitychange", syncTimer);
  }
}
