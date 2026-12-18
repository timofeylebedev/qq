// Pure roast schedule calculator and Russian copy formatter (Moscow wall clock).
import { plural, MONTHS } from "./util.js";

const NB = "\u00a0";
const pad2 = (n) => String(n).padStart(2, "0");

const DAYS_UPPER = ["ВС", "ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ"];
const DAYS_SHORT = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const DAYS_SAY = [
  "в воскресенье",
  "в понедельник",
  "во вторник",
  "в среду",
  "в четверг",
  "в пятницу",
  "в субботу"
].map((label) => label.replace(" ", NB));
const MONTHS_SHORT = ["Янв", "Фев", "Мар", "Апр", "Мая", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];

/** Find the next scheduled roast instant strictly after `from` (or current wall time in `tz`). */
export function nextRoast({ days, hour, tz, from }) {
  const now = from || new Date(Date.now() + tz * 3600e3);
  for (let offset = 0; offset < 8; offset++) {
    const candidate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset, hour));
    if (days.includes(candidate.getUTCDay()) && candidate > now) {
      return { now, at: candidate };
    }
  }
  return { now, at: now };
}

/** Format all roast countdown and delivery strings for a given schedule config. */
export function formatRoastState(cfg) {
  const { now, at } = nextRoast(cfg);
  const secondsLeft = Math.max(0, Math.floor((at - now) / 1000));
  const far = secondsLeft > 86400;
  const hh = Math.floor(secondsLeft / 3600);
  const mm = Math.floor(secondsLeft / 60) % 60;
  const ss = secondsLeft % 60;
  const countdownText = `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;

  const day = DAYS_UPPER[now.getUTCDay()];
  const clock = `${pad2(now.getUTCHours())}:${pad2(now.getUTCMinutes())}`;
  const dateLabel = `${DAYS_SHORT[at.getUTCDay()]}, ${at.getUTCDate()} ${MONTHS_SHORT[at.getUTCMonth()]}`;
  const sayText = far
    ? `Следующая обжарка ${DAYS_SAY[at.getUTCDay()]}, ${at.getUTCDate()}${NB}${MONTHS[at.getUTCMonth()]}`
    : "Следующая обжарка через ";

  const ceilHours = Math.ceil(secondsLeft / 3600);
  const hoursText =
    ceilHours <= 1
      ? "До обжарки меньше часа"
      : `До обжарки менее ${ceilHours}${NB}${ceilHours % 10 === 1 && ceilHours % 100 !== 11 ? "часа" : "часов"}`;

  const ceilMinutes = Math.max(1, Math.ceil(secondsLeft / 60));
  const inText = far
    ? `Ближайшая обжарка ${DAYS_SAY[at.getUTCDay()]}, ${at.getUTCDate()}${NB}${MONTHS[at.getUTCMonth()]}.`
    : hh >= 1
      ? `Ближайшая обжарка через ${hh}${NB}${plural(hh, "час", "часа", "часов")}.`
      : `Ближайшая обжарка через ${ceilMinutes}${NB}${plural(ceilMinutes, "минуту", "минуты", "минут")}.`;

  const shipAt = nextRoast({ ...cfg, from: at }).at;
  const shipPrep = shipAt.getUTCDay() === 2 ? "во" : "в";
  const shipText = `Передадим в${NB}доставку ${shipPrep}${NB}${DAYS_SHORT[shipAt.getUTCDay()]}, ${shipAt.getUTCDate()}${NB}${MONTHS[shipAt.getUTCMonth()]}`;

  return {
    now,
    at,
    secondsLeft,
    far,
    countdownText,
    day,
    clock,
    dateLabel,
    sayText,
    hoursText,
    inText,
    shipText
  };
}
