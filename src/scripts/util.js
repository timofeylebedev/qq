// Shared pure helpers used across browser scripts, templates, and build scripts.
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? "");
export const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} и ${list.at(-1)}` : list[0] || "");
export const word = (list, x) => list.find(([max]) => x <= max)?.[1] ?? "";
export const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? few : many; };
export const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
export const area = (r, axes) => {
  const { x, y } = axes, W = x.max - x.min, H = y.max - y.min;
  return { u: +((r.center.bright - x.min) / W).toFixed(4), v: +(1 - (r.center.body - y.min) / H).toFixed(4), ru: +(r.spread.bright / W).toFixed(4), rv: +(r.spread.body / H).toFixed(4) };
};
export const tasteWords = (c, W) => {
  const s = [word(W.acidity, c.coded.acidity), word(W.body, c.coded.density), word(W.unusual, c.position.unusual)].filter(Boolean).join(", ");
  return cap(s) + "." + (c.descriptors.length ? ` Во вкусе ${c.descriptors.map((d) => d.toLowerCase()).join(", ")}.` : "") + (c.robusta && W.robusta ? ` ${W.robusta}` : "");
};
