// Shared UI blocks: page heads, tabs, badges, media, tiles, form controls, dark panels, dialogs, contacts, menus.
import { esc, icon, href, cls, picture, rub } from "./util.mjs";
import { pack, photoOf } from "./components.mjs";

export const pageHead = ({ title, id = "", count = null, countAttr = "", aside = "", line = false, sub = "" }) =>
  `<div class="${cls("phead", line && "phead--line")}"><div class="phead__main"><h1 class="phead__title"${id ? ` id="${id}"` : ""}>${esc(title)}${count != null || countAttr ? `<span class="phead__count"${countAttr}>${count ?? ""}</span>` : ""}</h1>${sub}</div>${aside ? `<div class="phead__aside">${aside}</div>` : ""}</div>`;

export const subtabs = (ctx, items, { label, here } = {}) =>
  `<nav class="subtabs" aria-label="${esc(label)}"><ul>${items.map(([t, to]) => `<li><a class="subtabs__tab"${to ? ` href="${href(ctx, to)}"${here === to ? ' aria-current="page"' : ""}` : ""}>${esc(t)}</a></li>`).join("")}</ul></nav>`;

export const paneltabs = (items, { label, name }) =>
  `<div class="subtabs subtabs--panels" role="tablist" aria-label="${esc(label)}" data-tabs="${name}">${items.map(([t, id], i) => `<button class="subtabs__tab" type="button" role="tab" id="${name}-tab-${id}" aria-controls="${name}-${id}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ""}>${esc(t)}</button>`).join("")}</div>`;

export const badge = (n, label) => `<span class="badge"><span aria-hidden="true">${n}</span><span class="sr">${esc(label)}</span></span>`;

export function coffeeMedia(ctx, p, { sizes = "(min-width: 64em) 25vw, 50vw" } = {}) {
  const photo = photoOf(ctx, p);
  return photo ? `<div class="media media--photo" data-tone="black">${picture(photo[0], photo[1], { sizes, cls: "media__photo", decorative: true })}</div>` : `<div class="media" data-tone="cloud">${pack(p)}</div>`;
}

export const tiles = (list, { cols = "3", cls: c = "" } = {}) =>
  `<ul class="${cls("tiles", `tiles--${cols}`, c)}">${list.map((t) => `<li class="tile">${t.icon ? `<span class="tile__icon">${icon(t.icon)}</span>` : ""}${t.title ? `<h${t.level || 3} class="tile__title">${esc(t.title)}</h${t.level || 3}>` : ""}${t.html ?? (t.text ? `<p class="tile__text">${esc(t.text)}</p>` : "")}</li>`).join("")}</ul>`;

export const field = ({ name, label, hint = "", type = "text", value = "", autocomplete = "", required = false, id }) => {
  const fid = id || `f-${name}`;
  return `<div class="fcell"><label class="fcell__label" for="${fid}">${esc(label)}</label><input class="fcell__input" id="${fid}" name="${name}" type="${type}"${value ? ` value="${esc(value)}"` : ""}${hint ? ` placeholder="${esc(hint)}"` : ""}${autocomplete ? ` autocomplete="${autocomplete}"` : ""}${type === "tel" ? ' inputmode="tel"' : ""}${required ? " required" : ""}></div>`;
};
export const check = (name, text, { checked = false, value = "" } = {}) =>
  `<label class="choice choice--check"><input class="box" type="checkbox" name="${name}"${value ? ` value="${esc(value)}"` : ""}${checked ? " checked" : ""}><span>${esc(text)}</span></label>`;
export const radio = (name, value, text, aside = "", { checked = false, data = "" } = {}) =>
  `<label class="choice"><input class="box box--round" type="radio" name="${name}" value="${esc(value)}"${checked ? " checked" : ""}${data}><span>${esc(text)}</span>${aside ? `<span class="choice__aside">${esc(aside)}</span>` : ""}</label>`;

export const panel = (parts, { label = "", tag = "aside", attrs = "" } = {}) =>
  `<${tag} class="panel" data-tone="ink"${label ? ` aria-label="${esc(label)}"` : ""}${attrs}>${parts.map((p) => `<div class="${cls("panel__part", p.cls)}">${p.title ? `<h2 class="panel__title">${esc(p.title)}</h2>` : ""}${p.html}</div>`).join("")}</${tag}>`;

export const rows = (list, c = "") => `<dl class="${cls("prows", c)}">${list.map(([k, v, a = ""]) => `<div><dt>${esc(k)}</dt><dd${a}>${v}</dd></div>`).join("")}</dl>`;

export const dialog = ({ id, title, body, wide = false, open = false, home = "", homeTitle = "", extra = "" }) =>
  `<dialog class="${cls("dialog", wide && "dialog--wide", extra)}" id="${id}" aria-labelledby="${id}-title" data-dialog-box${open ? " data-open-on-load" : ""}${home ? ` data-home="${home}" data-home-title="${esc(homeTitle)}"` : ""}><div class="dialog__head"><h2 class="dialog__title" id="${id}-title" data-dialog-title>${esc(title)}</h2><button class="dialog__close" type="button" aria-label="Закрыть" data-dialog-close>${icon("close")}</button></div>${body}</dialog>`;

export function contacts(ctx, { level = 2, before = "" } = {}) {
  const c = ctx.company, tel = (t) => `<a href="tel:${t.replace(/[^\d+]/g, "")}">${esc(t).replace(/ /g, "&nbsp;")}</a>`;
  const places = c.places.map((p) => `<li class="place"><a class="place__map" href="${esc(p.maps)}" target="_blank" rel="noopener" aria-label="${esc(p.title)} на Яндекс Картах">${picture(p.map[0], p.map[1], { sizes: "(min-width: 48em) 50vw, 100vw", cls: "place__image" })}<span class="place__pin">${icon("pin")}</span></a><div class="place__card" data-tone="ink"><h${level + 1} class="place__title">${esc(p.title)}</h${level + 1}><p>${esc(p.address)}</p><p>${tel(p.phone)}</p><p><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></p></div></li>`).join("");
  const legal = tiles(c.legal.rows.map(([k, v]) => ({ html: `<p class="legal__key">${esc(k)}</p><p class="legal__value">${/^\+7/.test(v) ? tel(v) : /@/.test(v) ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : esc(v)}</p>` })), { cols: "5", cls: "legal" });
  return `<ul class="places">${places}</ul>${before}<h${level + 1} class="legal__title">${esc(c.legal.title)}</h${level + 1}>${legal}`;
}

export const linked = (ctx, s) => esc(s).replace(/\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g, (_, t, to) => (to ? `<a class="link" href="${href(ctx, to)}">${t}</a>` : t));
export const meta = (bits) => `<p class="meta">${bits.filter(Boolean).map((b) => `<span>${esc(b)}</span>`).join("")}</p>`;
export function menu(name, caption, type, options, { checked = null, summary = null, up = false } = {}) {
  const sum = summary || options.map(([, t]) => t).join(", ");
  return `<details class="${cls("filter", up && "filter--up")}" data-filter="${name}"><summary class="filter__summary"><span class="filter__caption">${esc(caption)}</span><span class="filter__value" data-filter-value data-all="${esc(sum)}">${esc(checked ? options.find(([v]) => v === checked)[1] : sum)}</span></summary><fieldset class="filter__options"><legend class="sr">${esc(caption)}</legend>${options.map(([v, t, extra = "", aside = null]) => `<label class="option"><input class="${type === "radio" ? "box box--round" : "box"}" type="${type}" name="${name}" value="${esc(v)}"${v === checked ? " checked" : ""}${extra}><span>${esc(t)}</span>${aside != null ? `<span class="option__n" data-n>${esc(aside)}</span>` : ""}</label>`).join("")}</fieldset></details>`;
}
export { rub };
