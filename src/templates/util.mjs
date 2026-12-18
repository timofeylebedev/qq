// Shared template helpers (Node build-time only).
// Note: read() passes the raw readFileSync string directly to JSON.parse so site-kit studio srcmap can track provenance.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { esc, plural, rub, MONTHS, formatDayUTC } from "../scripts/util.js";

const ROOT = resolve(import.meta.dirname, "../..");

export const read = (path) => JSON.parse(readFileSync(resolve(ROOT, path), "utf8"));
export { esc, plural, rub, MONTHS, formatDayUTC };

export const cls = (...classes) => classes.filter(Boolean).join(" ");
export const icon = (name, attrs = "") => `<svg data-icon="${esc(name)}"${attrs ? " " + attrs : ""}></svg>`;
export const lower = (str) => (str ? str.charAt(0).toLowerCase() + str.slice(1) : "");
export const productMap = (products) => new Map(products.map((p) => [p.slug, p]));

export const roastCfg = (site) =>
  esc(JSON.stringify({ days: site.roast.days, hour: site.roast.hour, tz: site.roast.timezoneOffset }));

/** Resolve a site-relative link, blocking unsafe URI schemes and HTML-escaping the result. */
export function href(ctx, to) {
  const target = String(to ?? "");
  if (/^\s*(javascript|data|vbscript):/i.test(target)) return "#";
  if (target === "#" || /^https?:\/\//i.test(target)) return esc(target);
  if (target.startsWith("#") && ctx.page === "home") return esc(target);
  return esc(ctx.rel + target);
}

/** Return footer social links whose SVG icon exists in src/assets/icons/. */
export function availableSocial(site) {
  return site.footer.social.filter(([, iconName]) =>
    existsSync(new URL(`../assets/icons/${iconName}.svg`, import.meta.url))
  );
}

/** Format a roast-schedule fact line (shared by home facts modal and delivery page). */
export function roastParagraph(text, cfg, hour, { cls: className = "", suffix = "" } = {}) {
  const attr = className ? ` class="${className}"` : "";
  if (text === "{roast}") {
    return `<p${attr} data-roast="${cfg}"><span data-roast-in>Ближайшая обжарка — по будням в ${esc(hour)}:00.</span></p>`;
  }
  return `<p${attr}>${esc(text.replace("{hour}", String(hour)))}${suffix}</p>`;
}

const IMAGES = read("src/data/images.json");
export const hasImage = (name) => Object.prototype.hasOwnProperty.call(IMAGES, name);

export function picture(name, alt, { sizes = "100vw", cls: className = "", eager = false, decorative = false } = {}) {
  const meta = IMAGES[name];
  if (!meta) throw new Error(`templates/util.mjs: unknown picture "${name}"`);
  const srcset = (ext) => meta.widths.map((w) => `/assets/img/${name}-${w}.${ext} ${w}w`).join(", ");
  const width = meta.widths.at(-1);
  const height = Math.round(width / meta.ratio);
  return (
    `<picture${className ? ` class="${className}"` : ""}>` +
    `<source type="image/avif" srcset="${srcset("avif")}" sizes="${esc(sizes)}">` +
    `<img src="/assets/img/${name}-${meta.widths[0]}.webp" srcset="${srcset("webp")}" sizes="${esc(sizes)}"` +
    ` width="${width}" height="${height}" alt="${decorative ? "" : esc(alt)}"` +
    `${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">` +
    `</picture>`
  );
}

export function heroVideo(className) {
  return (
    `<div class="${className}">` +
    `<video muted loop playsinline preload="none" poster="/assets/video/hero-poster.webp" aria-hidden="true" data-hero-video>` +
    `<source src="/assets/video/hero-1920.mp4" type="video/mp4" media="(min-width: 60em)">` +
    `<source src="/assets/video/hero-1280.mp4" type="video/mp4">` +
    `</video></div>`
  );
}

const FLAVOURS = read("data/flavours.json");
const FAMILY_DOT = Object.fromEntries(FLAVOURS.families.map((fam) => [fam.id, fam.dot]));

export function taste(descriptor) {
  const mapping = FLAVOURS.descriptors[descriptor];
  if (!mapping) return "other";
  const familyId =
    typeof mapping === "string"
      ? mapping
      : Object.entries(mapping).reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
  return FAMILY_DOT[familyId] || "other";
}
