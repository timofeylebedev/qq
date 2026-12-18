// Shared UI blocks: page heads, tabs, badges, media, tiles, form controls, dark panels, dialogs, contacts, menus.
import { cls, esc, href, icon, picture, rub } from "./util.mjs";
import { pack, photoOf } from "./components.mjs";

export function pageHead({ title, id = "", count = null, countAttr = "", aside = "", line = false, sub = "" }) {
  const countHtml =
    count != null || countAttr ? `<span class="phead__count"${countAttr}>${count != null ? esc(count) : ""}</span>` : "";
  return (
    `<div class="${cls("phead", line && "phead--line")}">` +
    `<div class="phead__main"><h1 class="phead__title"${id ? ` id="${esc(id)}"` : ""}>${esc(title)}${countHtml}</h1>${sub}</div>` +
    `${aside ? `<div class="phead__aside">${aside}</div>` : ""}` +
    `</div>`
  );
}

export function subtabs(ctx, items, { label, here } = {}) {
  const list = items
    .map(
      ([text, to]) =>
        `<li><a class="subtabs__tab"${to ? ` href="${href(ctx, to)}"${here === to ? ' aria-current="page"' : ""}` : ""}>${esc(text)}</a></li>`
    )
    .join("");
  return `<nav class="subtabs" aria-label="${esc(label)}"><ul>${list}</ul></nav>`;
}

export function paneltabs(items, { label, name }) {
  const buttons = items
    .map(
      ([text, id], idx) =>
        `<button class="subtabs__tab" type="button" role="tab" id="${esc(name)}-tab-${esc(id)}" aria-controls="${esc(name)}-${esc(id)}" aria-selected="${idx === 0}"${idx ? ' tabindex="-1"' : ""}>${esc(text)}</button>`
    )
    .join("");
  return `<div class="subtabs subtabs--panels" role="tablist" aria-label="${esc(label)}" data-tabs="${esc(name)}">${buttons}</div>`;
}

export const badge = (count, label) =>
  `<span class="badge"><span aria-hidden="true">${esc(count)}</span><span class="sr">${esc(label)}</span></span>`;

export function coffeeMedia(ctx, product, { sizes = "(min-width: 64em) 25vw, 50vw" } = {}) {
  const photo = photoOf(ctx, product);
  return photo
    ? `<div class="media media--photo" data-tone="black">${picture(photo[0], photo[1], { sizes, cls: "media__photo", decorative: true })}</div>`
    : `<div class="media" data-tone="cloud">${pack(product)}</div>`;
}

export function tiles(list, { cols = "3", cls: className = "" } = {}) {
  const items = list
    .map(
      (tile) =>
        `<li class="tile">` +
        `${tile.icon ? `<span class="tile__icon">${icon(tile.icon)}</span>` : ""}` +
        `${tile.title ? `<h${tile.level || 3} class="tile__title">${esc(tile.title)}</h${tile.level || 3}>` : ""}` +
        `${tile.html ?? (tile.text ? `<p class="tile__text">${esc(tile.text)}</p>` : "")}` +
        `</li>`
    )
    .join("");
  return `<ul class="${cls("tiles", `tiles--${cols}`, className)}">${items}</ul>`;
}

export function field({ name, label, hint = "", type = "text", value = "", autocomplete = "", required = false, id, attrs = "" }) {
  const fid = id || `f-${name}`;
  return (
    `<div class="fcell"${attrs}>` +
    `<label class="fcell__label" for="${esc(fid)}">${esc(label)}</label>` +
    `<input class="fcell__input" id="${esc(fid)}" name="${esc(name)}" type="${esc(type)}"` +
    `${value ? ` value="${esc(value)}"` : ""}` +
    `${hint ? ` placeholder="${esc(hint)}"` : ""}` +
    `${autocomplete ? ` autocomplete="${esc(autocomplete)}"` : ""}` +
    `${type === "tel" ? ' inputmode="tel"' : ""}` +
    `${required ? " required" : ""}>` +
    `</div>`
  );
}

export const check = (name, text, { checked = false, value = "" } = {}) =>
  `<label class="choice choice--check"><input class="box" type="checkbox" name="${esc(name)}"${value ? ` value="${esc(value)}"` : ""}${checked ? " checked" : ""}><span>${esc(text)}</span></label>`;

export const radio = (name, value, text, aside = "", { checked = false, data = "" } = {}) =>
  `<label class="choice"><input class="box box--round" type="radio" name="${esc(name)}" value="${esc(value)}"${checked ? " checked" : ""}${data}><span>${esc(text)}</span>${aside ? `<span class="choice__aside">${esc(aside)}</span>` : ""}</label>`;

export function panel(parts, { label = "", tag = "aside", attrs = "" } = {}) {
  const sections = parts
    .map(
      (part) =>
        `<div class="${cls("panel__part", part.cls)}">${part.title ? `<h2 class="panel__title">${esc(part.title)}</h2>` : ""}${part.html}</div>`
    )
    .join("");
  return `<${tag} class="panel" data-tone="ink"${label ? ` aria-label="${esc(label)}"` : ""}${attrs}>${sections}</${tag}>`;
}

export const rows = (list, className = "") =>
  `<dl class="${cls("prows", className)}">${list
    .map(([key, value, ddAttrs = ""]) => `<div><dt>${esc(key)}</dt><dd${ddAttrs}>${value}</dd></div>`)
    .join("")}</dl>`;

export function dialog({ id, title, body, wide = false, open = false, home = "", homeTitle = "", extra = "" }) {
  return (
    `<dialog class="${cls("dialog", wide && "dialog--wide", extra)}" id="${esc(id)}" aria-labelledby="${esc(id)}-title" data-dialog-box` +
    `${open ? " data-open-on-load" : ""}` +
    `${home ? ` data-home="${esc(home)}" data-home-title="${esc(homeTitle)}"` : ""}>` +
    `<div class="dialog__head"><h2 class="dialog__title" id="${esc(id)}-title" data-dialog-title>${esc(title)}</h2>` +
    `<button class="dialog__close" type="button" aria-label="Закрыть" data-dialog-close>${icon("close")}</button></div>` +
    `${body}</dialog>`
  );
}

export function contacts(ctx, { level = 2, before = "" } = {}) {
  const company = ctx.company;
  const formatTel = (phone) => `<a href="tel:${phone.replace(/[^\d+]/g, "")}">${esc(phone).replace(/ /g, "&nbsp;")}</a>`;

  const places = company.places
    .map(
      (place) =>
        `<li class="place">` +
        `<a class="place__map" href="${esc(place.maps)}" target="_blank" rel="noopener" aria-label="${esc(place.title)} на Яндекс Картах">` +
        `${picture(place.map[0], place.map[1], { sizes: "(min-width: 48em) 50vw, 100vw", cls: "place__image" })}` +
        `<span class="place__pin">${icon("pin")}</span></a>` +
        `<div class="place__card" data-tone="ink">` +
        `<h${level + 1} class="place__title">${esc(place.title)}</h${level + 1}>` +
        `<p>${esc(place.address)}</p><p>${formatTel(place.phone)}</p>` +
        `<p><a href="mailto:${esc(place.email)}">${esc(place.email)}</a></p></div></li>`
    )
    .join("");

  const legalTiles = tiles(
    company.legal.rows.map(([key, val]) => ({
      html:
        `<p class="legal__key">${esc(key)}</p>` +
        `<p class="legal__value">${/^\+7/.test(val) ? formatTel(val) : /@/.test(val) ? `<a href="mailto:${esc(val)}">${esc(val)}</a>` : esc(val)}</p>`
    })),
    { cols: "5", cls: "legal" }
  );

  return `<ul class="places">${places}</ul>${before}<h${level + 1} class="legal__title">${esc(company.legal.title)}</h${level + 1}>${legalTiles}`;
}

export const linked = (ctx, text) =>
  esc(text).replace(/\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g, (_, label, to) =>
    to ? `<a class="link" href="${href(ctx, to)}">${label}</a>` : label
  );

export const meta = (bits) =>
  `<p class="meta">${bits.filter(Boolean).map((bit) => `<span>${esc(bit)}</span>`).join("")}</p>`;

export function menu(name, caption, type, options, { checked = null, summary = null, up = false } = {}) {
  const defaultSummary = summary || options.map(([, label]) => label).join(", ");
  const activeLabel = checked ? options.find(([val]) => val === checked)?.[1] ?? defaultSummary : defaultSummary;
  const inputCls = type === "radio" ? "box box--round" : "box";

  const optionHtml = options
    .map(
      ([val, label, extra = "", aside = null]) =>
        `<label class="option">` +
        `<input class="${inputCls}" type="${type}" name="${esc(name)}" value="${esc(val)}"${val === checked ? " checked" : ""}${extra}>` +
        `<span>${esc(label)}</span>` +
        `${aside != null ? `<span class="option__n" data-n>${esc(aside)}</span>` : ""}` +
        `</label>`
    )
    .join("");

  return (
    `<details class="${cls("filter", up && "filter--up")}" data-filter="${esc(name)}">` +
    `<summary class="filter__summary"><span class="filter__caption">${esc(caption)}</span>` +
    `<span class="filter__value" data-filter-value data-all="${esc(defaultSummary)}">${esc(activeLabel)}</span></summary>` +
    `<fieldset class="filter__options"><legend class="sr">${esc(caption)}</legend>${optionHtml}</fieldset>` +
    `</details>`
  );
}

export { rub };
