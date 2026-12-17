// Shared template helpers (Node build-time only).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { esc, plural, MONTHS } from "../scripts/util.js";

const root = resolve(import.meta.dirname, "../..");
export const read = (p) => JSON.parse(readFileSync(resolve(root, p), "utf8"));
export { esc, plural, MONTHS };
export const cls = (...c) => c.filter(Boolean).join(" ");
export const icon = (name, attrs = "") => `<svg data-icon="${name}"${attrs ? " " + attrs : ""}></svg>`;
export const rub = (n) => (n == null ? "—" : n.toLocaleString("ru-RU").replace(/\u00a0/g, " ") + " ₽");
export const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
export const roastCfg = (site) => esc(JSON.stringify({ days: site.roast.days, hour: site.roast.hour, tz: site.roast.timezoneOffset }));
export const href = (ctx, to) => (to === "#" || /^https?:/.test(to) ? to : to.startsWith("#") && ctx.page === "home" ? to : ctx.rel + to);

const IMAGES = read("src/data/images.json");
export function picture(name, alt, { sizes = "100vw", cls: c = "", eager = false, decorative = false } = {}) {
  const im = IMAGES[name];
  if (!im) throw new Error("no picture " + name);
  const set = (ext) => im.widths.map((w) => `/assets/img/${name}-${w}.${ext} ${w}w`).join(", ");
  const w = im.widths.at(-1), h = Math.round(w / im.ratio);
  return `<picture${c ? ` class="${c}"` : ""}><source type="image/avif" srcset="${set("avif")}" sizes="${sizes}">` +
    `<img src="/assets/img/${name}-${im.widths[0]}.webp" srcset="${set("webp")}" sizes="${sizes}" width="${w}" height="${h}"` +
    ` alt="${decorative ? "" : esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"></picture>`;
}

export const heroVideo = (c) => `<div class="${c}"><video muted loop playsinline preload="none" poster="/assets/video/hero-poster.webp" aria-hidden="true" data-hero-video>` +
  `<source src="/assets/video/hero-1920.mp4" type="video/mp4" media="(min-width: 60em)"><source src="/assets/video/hero-1280.mp4" type="video/mp4"></video></div>`;

const FLAVOURS = read("data/flavours.json"), DOT = Object.fromEntries(FLAVOURS.families.map((f) => [f.id, f.dot]));
export function taste(d) {
  const m = FLAVOURS.descriptors[d];
  if (!m) return "other";
  return DOT[typeof m === "string" ? m : Object.entries(m).reduce((a, b) => (b[1] > a[1] ? b : a))[0]] || "other";
}
