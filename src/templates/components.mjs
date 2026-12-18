// Shared coffee components: product card, descriptor pills, taste chart/rows/dots, packshots, buy row.
import { existsSync } from "node:fs";
import { cls, esc, hasImage, href, icon, lower, picture, read, rub, taste } from "./util.mjs";

const SCALES = [
  ["density", "Плотность", 1],
  ["acidity", "Кислотность", 1],
  ["sweetness", "Сладость", 1],
  ["ferment", "Фермент", 0]
];

export const pills = (descriptors) =>
  `<ul class="pills">${descriptors
    .map((d) => `<li class="pill" style="--dot: var(--c-taste-${taste(d)})">${esc(d)}</li>`)
    .join("")}</ul>`;

export function tasteChart(values) {
  const rows = SCALES.filter(([key]) => values[key] != null);
  const stepX = 18;
  const rowH = 28;
  const radius = 5;
  const points = rows.map(([key, , from], idx) => [radius + (values[key] - from) * stepX, rowH / 2 + idx * rowH]);
  const gridDots = rows
    .map((_, rowIdx) =>
      [0, 1, 2, 3, 4]
        .map((colIdx) => `<circle cx="${radius + colIdx * stepX}" cy="${rowH / 2 + rowIdx * rowH}" r="1.5"/>`)
        .join("")
    )
    .join("");
  const listItems = rows
    .map(
      ([key, label, from]) =>
        `<div><dt>${label}</dt><dd class="sr">${String(values[key]).replace(".", ",")} из ${from ? 5 : 4}</dd></div>`
    )
    .join("");
  const polylinePoints = points.map((pt) => pt.join(",")).join(" ");
  const valueDots = points.map(([x, y]) => `<circle class="taste__dot" cx="${x}" cy="${y}" r="${radius}"/>`).join("");

  return (
    `<div class="taste" style="--rows: ${rows.length}">` +
    `<dl class="taste__list">${listItems}</dl>` +
    `<svg class="taste__plot" viewBox="0 0 ${radius * 2 + 4 * stepX} ${rows.length * rowH}" aria-hidden="true" focusable="false">` +
    `<g class="taste__grid">${gridDots}</g>` +
    `<polyline class="taste__line" points="${polylinePoints}"/>` +
    `${valueDots}</svg></div>`
  );
}

const TASTE_DATA = read("src/data/taste.json");
const POS_BY_SLUG = new Map(TASTE_DATA.coffees.map((c) => [c.slug, c.position]));
const SCALE_AXES = [
  { id: "bright", label: "Кислотность", words: ["мягкая", "средняя", "яркая"], ends: ["мягкий", "яркий"] },
  { id: "body", label: "Плотность", words: ["лёгкая", "средняя", "высокая"], ends: ["лёгкий", "плотный"] },
  {
    id: "unusual",
    label: "Фермент",
    words: ["классический вкус", "чуть необычный вкус", "необычный вкус"],
    ends: ["классический", "необычный"]
  }
].map((axis) => {
  const vals = TASTE_DATA.coffees.map((c) => c.position[axis.id]);
  return { ...axis, lo: Math.min(...vals), hi: Math.max(...vals) };
});
const LONGEST_END = SCALE_AXES.flatMap((a) => a.ends).reduce((best, word) => (word.length > best.length ? word : best), "");

export function tasteRows(product) {
  const pos = POS_BY_SLUG.get(product.slug);
  if (!pos) return "";
  const ratioOf = (axis) => (axis.hi > axis.lo ? (pos[axis.id] - axis.lo) / (axis.hi - axis.lo) : 0.5);
  const summary =
    SCALE_AXES.map((axis) => {
      const t = ratioOf(axis);
      const word = axis.words[t < 1 / 3 ? 0 : t < 2 / 3 ? 1 : 2];
      return `${axis.label}: ${word} для QQ`;
    }).join(". ") + ".";

  const rowsHtml = SCALE_AXES.map(
    (axis) =>
      `<span class="scale__end" data-w="${esc(LONGEST_END)}">${esc(axis.ends[0])}</span>` +
      `<span class="scale__line"><i class="scale__dot" style="--t: ${ratioOf(axis).toFixed(3)}"></i></span>` +
      `<span class="scale__end" data-w="${esc(LONGEST_END)}">${esc(axis.ends[1])}</span>`
  ).join("");

  return `<div class="scale scale--tile"><div class="scale__rows" aria-hidden="true">${rowsHtml}</div><p class="sr">${esc(summary)}</p></div>`;
}

export function tasteDots(product) {
  const rows = SCALES.filter(([key]) => product.taste?.[key] != null && product.taste[key] !== "");
  if (!rows.length) return "";
  const items = rows
    .map(([key, label, from]) => {
      const val = Number(product.taste[key]);
      const segments = Array.from({ length: 5 }, (_, j) => {
        const attr = val >= j + 1 ? " data-on" : val > j ? " data-half" : "";
        return `<i${attr}></i>`;
      }).join("");
      return (
        `<div class="props__row"><dt>${label}</dt><dd>` +
        `<span class="props__dots" aria-hidden="true">${segments}</span>` +
        `<span class="sr">${String(val).replace(".", ",")} из ${from ? 5 : 4}</span>` +
        `</dd></div>`
      );
    })
    .join("");
  return `<dl class="props">${items}</dl>`;
}

const PACK_DIR = new URL("../assets/pack/", import.meta.url);
export const hasPackshot = (slug) => hasImage(`shot-${slug}`);
export const packSrc = (slug, px) =>
  existsSync(new URL(`${slug}-${px}.webp`, PACK_DIR)) ? `/assets/pack/${slug}-${px}.webp` : `/assets/pack/pack-${px}.webp`;

export function pack(product, { size = "card", eager = false, sizes } = {}) {
  if (hasPackshot(product.slug)) {
    const defaultSizes =
      size === "hero" ? "(min-width: 48em) 50vw, 100vw" : "(min-width: 64em) 33vw, (min-width: 48em) 50vw, 100vw";
    return `<div class="${cls("pack", `pack--${size}`, "pack--scene")}">${picture(`shot-${product.slug}`, `Пакет кофе ${product.name}`, { sizes: sizes || defaultSizes, cls: "pack__scene", eager })}</div>`;
  }
  const px = size === "hero" ? 1024 : 512;
  return `<div class="${cls("pack", `pack--${size}`)}"><img class="pack__img" src="${packSrc(product.slug, px)}" alt="Пакет кофе ${esc(product.name)}" width="${px}" height="${px}"${eager ? "" : ' loading="lazy"'} decoding="async"></div>`;
}

export function buyRow(product, { tone = "light", idp, out = false, choose = false }) {
  const weights = product.weights.filter((w) => w.grams >= 200).slice(0, 2);
  const options = weights.length ? weights : product.weights.slice(0, 2);
  const first = options[0];
  const hiddenSets = choose
    ? '<input type="hidden" name="grind" value="" data-set="grind"><input type="hidden" name="roast" value="" data-set="roast">'
    : "";
  const radios = options
    .map(
      (w, idx) =>
        `<label class="weight"><input type="radio" name="w-${esc(idp)}" value="${esc(w.label)}" data-price="${w.price ?? ""}"${idx === 0 ? " checked" : ""}><span>${esc(w.label)}</span></label>`
    )
    .join("");
  const selectOpts = options.map((w) => `<option value="${esc(w.label)}">${esc(w.label)}</option>`).join("");
  const addButton =
    out || !first
      ? '<button class="buy__add" type="submit" disabled>Скоро вернётся</button>'
      : `<button class="buy__add" type="submit" aria-label="В корзину: ${esc(product.name)}, ${esc(first.label)}, ${rub(first.price)}">${icon("bag-fill")}<span class="buy__price" data-price-out>${rub(first.price)}</span></button>`;

  return (
    `<form class="${cls("buy", tone === "dark" && "buy--dark")}" data-buy data-slug="${esc(product.slug)}" action="#">` +
    `${hiddenSets}` +
    `<div class="buy__weights"><span class="buy__radios" role="radiogroup" aria-label="Вес">${radios}</span>` +
    `<select class="buy__select" aria-label="Вес" data-weight-select>${selectOpts}</select>` +
    `${icon("chevron-down", 'class="buy__chevron"')}</div>` +
    `${addButton}</form>`
  );
}

export function cardText(product) {
  return [
    product.short && product.short.replace(/\.$/, "") + ".",
    product.descriptors.length && "Во вкусе " + product.descriptors.map(lower).join(", ") + "."
  ]
    .filter(Boolean)
    .join(" ");
}

export const photoOf = (ctx, product) => (product?.line === "Special" && ctx.site.photos.bySlug[product.slug]) || null;

export function card(
  ctx,
  product,
  { size = "third", heading = 3, wait = false, text = null, choose = false, out = false } = {}
) {
  const photo = photoOf(ctx, product);
  const tone = photo ? "dark" : "light";
  const price = product.weights.find((w) => w.grams === 200)?.price ?? product.weights[0]?.price ?? 0;
  const sizes =
    size === "half"
      ? "(min-width: 64em) 50vw, (min-width: 48em) 50vw, 100vw"
      : "(min-width: 64em) 33vw, (min-width: 48em) 50vw, 100vw";
  const media = photo ? picture(photo[0], photo[1], { sizes, cls: "card__photo", decorative: true }) : pack(product, { sizes });
  const unavailable = ctx.site.shop.unavailable.includes(product.slug);

  return (
    `<article class="${cls("card", `card--${size}`, `card--${tone}`)}" data-card data-slug="${esc(product.slug)}"` +
    `${out ? " data-out" : ""}${wait ? " data-wait" : ""} data-price="${price}"` +
    ` data-created="${esc(product.created || "")}" data-countries="${esc(product.countries.join("|"))}">` +
    `<div class="card__media">${media}` +
    `<div class="card__top">` +
    `<h${heading} class="card__title"><a class="card__link" href="${href(ctx, `coffee/${product.slug}/`)}">${esc(product.name)}</a></h${heading}>` +
    `<button class="fav" type="button" aria-pressed="false" aria-label="В избранное: ${esc(product.name)}" data-fav="${esc(product.slug)}">${icon("heart", 'class="i-off"')}${icon("heart-fill", 'class="i-on"')}</button>` +
    `</div>` +
    `${buyRow(product, { tone, idp: `${ctx.page}-${product.slug}`, out: unavailable, choose })}` +
    `</div>` +
    `${tasteDots(product)}` +
    `${choose ? '<p class="card__tag" data-tag hidden></p>' : ""}` +
    `<p class="card__text">${esc(text ?? cardText(product))}</p>` +
    `</article>`
  );
}
