// Roast schedule countdown (Moscow wall clock) and SVG seven-segment digit display.
import { plural, MONTHS } from "./util.js";

const NB = "\u00a0", pad = (n) => String(n).padStart(2, "0");
const DAYS = ["ВС", "ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ"], DAYS_L = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const DAYS_SAY = ["в воскресенье", "в понедельник", "во вторник", "в среду", "в четверг", "в пятницу", "в субботу"].map((d) => d.replace(" ", NB));
const MONTHS_S = ["Янв", "Фев", "Мар", "Апр", "Мая", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];

function setDigits(svg, text) {
  const lit = svg.dataset.lit.split(" "), cells = svg.querySelectorAll("[data-cell]"); let i = 0;
  for (const ch of text) if (ch !== ":" && cells[i]) { const on = lit[+ch] || ""; for (const s of cells[i++].children) s.classList.toggle("on", on.includes(s.dataset.s)); }
  for (const c of svg.querySelectorAll("[data-colon]")) c.classList.add("on");
}

export function nextRoast({ days, hour, tz, from }) {
  const now = from || new Date(Date.now() + tz * 3600e3);
  for (let d = 0; d < 8; d++) {
    const t = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + d, hour));
    if (days.includes(t.getUTCDay()) && t > now) return { now, at: t };
  }
  return { now, at: now };
}

export function initRoast() {
  for (const el of document.querySelectorAll("[data-roast]")) {
    const cfg = JSON.parse(el.dataset.roast), $ = (s) => el.querySelector(s);
    const day = $("[data-roast-day]"), clock = $("[data-roast-clock]"), date = $("[data-roast-date]"), say = $("[data-roast-say]");
    const count = $("[data-roast-count]"), hours = $("[data-roast-hours]"), ship = $("[data-ship-date]"), inn = $("[data-roast-in]"), digits = $("svg.digits");
    const tick = () => {
      const { now, at } = nextRoast(cfg), left = Math.max(0, Math.floor((at - now) / 1000)), far = left > 86400;
      const text = `${pad(Math.floor(left / 3600))}:${pad(Math.floor(left / 60) % 60)}:${pad(left % 60)}`;
      if (day) day.textContent = DAYS[now.getUTCDay()];
      if (clock) clock.textContent = `${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}`;
      if (count) count.textContent = far && date ? "" : text;
      if (digits) { setDigits(digits, text); digits.toggleAttribute("hidden", far && !!date); }
      if (date) {
        date.hidden = !far;
        if (far) { date.textContent = `${DAYS_L[at.getUTCDay()]}, ${at.getUTCDate()} ${MONTHS_S[at.getUTCMonth()]}`; date.style.setProperty("--n", date.textContent.length); }
        if (say) say.textContent = far ? `Следующая обжарка ${DAYS_SAY[at.getUTCDay()]}, ${at.getUTCDate()}${NB}${MONTHS[at.getUTCMonth()]}` : "Следующая обжарка через ";
      }
      if (hours) { const h = Math.ceil(left / 3600); hours.textContent = h <= 1 ? "До обжарки меньше часа" : `До обжарки менее ${h}${NB}${h % 10 === 1 && h % 100 !== 11 ? "часа" : "часов"}`; }
      if (inn) {
        const h = Math.floor(left / 3600), m = Math.max(1, Math.ceil(left / 60));
        inn.textContent = far ? `Ближайшая обжарка ${DAYS_SAY[at.getUTCDay()]}, ${at.getUTCDate()}${NB}${MONTHS[at.getUTCMonth()]}.`
          : h >= 1 ? `Ближайшая обжарка через ${h}${NB}${plural(h, "час", "часа", "часов")}.` : `Ближайшая обжарка через ${m}${NB}${plural(m, "минуту", "минуты", "минут")}.`;
      }
      if (ship) { const out = nextRoast({ ...cfg, from: at }).at; ship.textContent = `Передадим в${NB}доставку в${NB}${DAYS_L[out.getUTCDay()]}, ${out.getUTCDate()}${NB}${MONTHS[out.getUTCMonth()]}`; }
    };
    tick(); setInterval(tick, count ? 1000 : 60000);
  }
}
