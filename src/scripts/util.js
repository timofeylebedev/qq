// Shared pure helpers used across browser scripts, templates, and build scripts.

export const MONTHS = [
  "января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря"
];

export const MONTHS_IN = [
  "январе", "феврале", "марте", "апреле", "мае", "июне",
  "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"
];

/** Clamp `value` into `[min, max]`. */
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Uppercase the first character of a string. */
export const cap = (str) => (str ? str[0].toUpperCase() + str.slice(1) : str);

/** Escape HTML special characters for safe interpolation in text and double-quoted attributes. */
export const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Interpolate `{key}` placeholders using `values`. */
export const fill = (template, values) =>
  String(template ?? "").replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");

/** Join a Russian list with commas and final "и". */
export function and(list) {
  if (list.length <= 1) return list[0] || "";
  return `${list.slice(0, -1).join(", ")} и ${list.at(-1)}`;
}

/** Pick the first label whose upper bound is >= `value`. */
export const word = (thresholds, value) => thresholds.find(([max]) => value <= max)?.[1] ?? "";

/** Russian cardinal pluralization (handles negative numbers safely). */
export function plural(count, one, few, many) {
  const n = Math.abs(Math.trunc(Number(count) || 0));
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

/** Format a ruble price using non-breaking spaces (e.g. "1 180 ₽", or "—" when missing). */
export function rub(amount) {
  if (amount == null || amount === "" || Number.isNaN(Number(amount))) return "—";
  return Number(amount).toLocaleString("ru-RU").replace(/\s/g, "\u00a0") + "\u00a0₽";
}

/** Format an ISO date string (YYYY-MM-DD...) in UTC as "D месяца". */
export function formatDayUTC(iso) {
  if (!iso || typeof iso !== "string") return "";
  const date = new Date(iso.slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** Project a taste region onto normalized [0..1] map coordinates. */
export function area(region, axes) {
  const { x, y } = axes;
  const spanX = x.max - x.min || 1;
  const spanY = y.max - y.min || 1;
  return {
    u: +((region.center.bright - x.min) / spanX).toFixed(4),
    v: +(1 - (region.center.body - y.min) / spanY).toFixed(4),
    ru: +(region.spread.bright / spanX).toFixed(4),
    rv: +(region.spread.body / spanY).toFixed(4)
  };
}

/** Render a concise Russian taste description for a coffee. */
export function tasteWords(coffee, words) {
  const traits = [
    word(words.acidity, coffee.coded.acidity),
    word(words.body, coffee.coded.density),
    word(words.unusual, coffee.position.unusual)
  ]
    .filter(Boolean)
    .join(", ");

  const parts = [];
  if (traits) parts.push(`${cap(traits)}.`);
  if (coffee.descriptors?.length) {
    parts.push(`Во вкусе ${coffee.descriptors.map((d) => d.toLowerCase()).join(", ")}.`);
  }
  if (coffee.robusta && words.robusta) parts.push(words.robusta);
  return parts.join(" ");
}
