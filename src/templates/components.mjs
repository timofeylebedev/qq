// Shared coffee components: product card, descriptor pills, taste chart/rows/dots, packshots, buy row.
import { existsSync } from "node:fs";
import { esc, icon, href, cls, picture, rub, taste, lower, read } from "./util.mjs";

export const pills = (list) => `<ul class="pills">${list.map((d) => `<li class="pill" style="--dot: var(--c-taste-${taste(d)})">${esc(d)}</li>`).join("")}</ul>`;

const SCALES = [["density", "Плотность", 1], ["acidity", "Кислотность", 1], ["sweetness", "Сладость", 1], ["ferment", "Фермент", 0]];
export function tasteChart(t) {
  const rows = SCALES.filter(([k]) => t[k] != null), S = 18, R = 28, r = 5;
  const pts = rows.map(([k, , from], i) => [r + (t[k] - from) * S, R / 2 + i * R]);
  const dots = rows.map((_, i) => [0, 1, 2, 3, 4].map((j) => `<circle cx="${r + j * S}" cy="${R / 2 + i * R}" r="1.5"/>`).join("")).join("");
  return `<div class="taste" style="--rows: ${rows.length}"><dl class="taste__list">${rows.map(([k, l, f]) => `<div><dt>${l}</dt><dd class="sr">${String(t[k]).replace(".", ",")} из ${f ? 5 : 4}</dd></div>`).join("")}</dl><svg class="taste__plot" viewBox="0 0 ${r * 2 + 4 * S} ${rows.length * R}" aria-hidden="true" focusable="false"><g class="taste__grid">${dots}</g><polyline class="taste__line" points="${pts.map((p) => p.join(",")).join(" ")}"/>${pts.map(([x, y]) => `<circle class="taste__dot" cx="${x}" cy="${y}" r="${r}"/>`).join("")}</svg></div>`;
}

const TASTE = read("src/data/taste.json"), POS = new Map(TASTE.coffees.map((c) => [c.slug, c.position]));
const AXES = [
  { id: "bright", label: "Кислотность", words: ["мягкая", "средняя", "яркая"], ends: ["мягкий", "яркий"] },
  { id: "body", label: "Плотность", words: ["лёгкая", "средняя", "высокая"], ends: ["лёгкий", "плотный"] },
  { id: "unusual", label: "Фермент", words: ["классический вкус", "чуть необычный вкус", "необычный вкус"], ends: ["классический", "необычный"] }
].map((a) => { const v = TASTE.coffees.map((c) => c.position[a.id]); return { ...a, lo: Math.min(...v), hi: Math.max(...v) }; });
const LONGEST = AXES.flatMap((a) => a.ends).reduce((w, x) => (x.length > w.length ? x : w), "");

export function tasteRows(p) {
  const pos = POS.get(p.slug); if (!pos) return "";
  const at = (a) => (a.hi > a.lo ? (pos[a.id] - a.lo) / (a.hi - a.lo) : 0.5);
  const say = AXES.map((a) => { const t = at(a); return `${a.label}: ${a.words[t < 1 / 3 ? 0 : t < 2 / 3 ? 1 : 2]} для QQ`; }).join(". ") + ".";
  return `<div class="scale scale--tile"><div class="scale__rows" aria-hidden="true">${AXES.map((a) => `<span class="scale__end" data-w="${esc(LONGEST)}">${esc(a.ends[0])}</span><span class="scale__line"><i class="scale__dot" style="--t: ${at(a).toFixed(3)}"></i></span><span class="scale__end" data-w="${esc(LONGEST)}">${esc(a.ends[1])}</span>`).join("")}</div><p class="sr">${esc(say)}</p></div>`;
}

export function tasteDots(p) {
  const rows = SCALES.filter(([k]) => p.taste?.[k] != null && p.taste[k] !== "");
  if (!rows.length) return "";
  return `<dl class="props">${rows.map(([k, l, f]) => {
    const v = Number(p.taste[k]);
    return `<div class="props__row"><dt>${l}</dt><dd><span class="props__dots" aria-hidden="true">${Array.from({ length: 5 }, (_, j) => `<i${v >= j + 1 ? " data-on" : v > j ? " data-half" : ""}></i>`).join("")}</span><span class="sr">${String(v).replace(".", ",")} из ${f ? 5 : 4}</span></dd></div>`;
  }).join("")}</dl>`;
}

const PACKS = new URL("../assets/pack/", import.meta.url), LOTS = read("src/data/images.json");
export const packSrc = (slug, px) => (existsSync(new URL(`${slug}-${px}.webp`, PACKS)) ? `/assets/pack/${slug}-${px}.webp` : `/assets/pack/pack-${px}.webp`);
export function pack(p, { size = "card", eager = false, sizes } = {}) {
  if (LOTS[`shot-${p.slug}`]) return `<div class="${cls("pack", `pack--${size}`, "pack--scene")}">${picture(`shot-${p.slug}`, `Пакет кофе ${p.name}`, { sizes: sizes || (size === "hero" ? "(min-width: 48em) 50vw, 100vw" : "(min-width: 64em) 33vw, (min-width: 48em) 50vw, 100vw"), cls: "pack__scene", eager })}</div>`;
  const px = size === "hero" ? 1024 : 512;
  return `<div class="${cls("pack", `pack--${size}`)}"><img class="pack__img" src="${packSrc(p.slug, px)}" alt="Пакет кофе ${esc(p.name)}" width="${px}" height="${px}"${eager ? "" : ' loading="lazy"'} decoding="async"></div>`;
}

export function buyRow(p, { tone = "light", idp, out = false, choose = false }) {
  const ws = p.weights.filter((w) => w.grams >= 200).slice(0, 2), first = ws[0];
  return `<form class="${cls("buy", tone === "dark" && "buy--dark")}" data-buy data-slug="${p.slug}" action="#">${choose ? '<input type="hidden" name="grind" value="" data-set="grind"><input type="hidden" name="roast" value="" data-set="roast">' : ""}<div class="buy__weights"><span class="buy__radios" role="radiogroup" aria-label="Вес">${ws.map((w, i) => `<label class="weight"><input type="radio" name="w-${idp}" value="${esc(w.label)}" data-price="${w.price ?? ""}"${i === 0 ? " checked" : ""}><span>${esc(w.label)}</span></label>`).join("")}</span><select class="buy__select" aria-label="Вес" data-weight-select>${ws.map((w) => `<option value="${esc(w.label)}">${esc(w.label)}</option>`).join("")}</select>${icon("chevron-down", 'class="buy__chevron"')}</div>${out ? '<button class="buy__add" type="submit" disabled>Скоро вернётся</button>' : `<button class="buy__add" type="submit" aria-label="В корзину: ${esc(p.name)}, ${esc(first.label)}, ${rub(first.price)}">${icon("bag-fill")}<span class="buy__price" data-price-out>${rub(first.price)}</span></button>`}</form>`;
}

export const cardText = (p) => [p.short && p.short.replace(/\.$/, "") + ".", p.descriptors.length && "Во вкусе " + p.descriptors.map(lower).join(", ") + "."].filter(Boolean).join(" ");
export const photoOf = (ctx, p) => (p?.line === "Special" && ctx.site.photos.bySlug[p.slug]) || null;

export function card(ctx, p, { size = "third", heading = 3, wait = false, text = null, choose = false } = {}) {
  const photo = photoOf(ctx, p), tone = photo ? "dark" : "light", price = p.weights.find((w) => w.grams === 200)?.price ?? p.weights[0]?.price ?? 0;
  const sizes = size === "half" ? "(min-width: 64em) 50vw, (min-width: 48em) 50vw, 100vw" : "(min-width: 64em) 33vw, (min-width: 48em) 50vw, 100vw";
  return `<article class="${cls("card", `card--${size}`, `card--${tone}`)}" data-card data-slug="${p.slug}"${wait ? " data-wait" : ""} data-price="${price}" data-created="${p.created || ""}" data-countries="${esc(p.countries.join("|"))}"><div class="card__media">${photo ? picture(photo[0], photo[1], { sizes, cls: "card__photo", decorative: true }) : pack(p, { sizes })}<div class="card__top"><h${heading} class="card__title"><a class="card__link" href="${href(ctx, `coffee/${p.slug}/`)}">${esc(p.name)}</a></h${heading}><button class="fav" type="button" aria-pressed="false" aria-label="В избранное: ${esc(p.name)}" data-fav="${p.slug}">${icon("heart", 'class="i-off"')}${icon("heart-fill", 'class="i-on"')}</button></div>${buyRow(p, { tone, idp: `${ctx.page}-${p.slug}`, out: ctx.site.shop.unavailable.includes(p.slug), choose })}</div>${tasteDots(p)}${choose ? '<p class="card__tag" data-tag hidden></p>' : ""}<p class="card__text">${text ?? esc(cardText(p))}</p></article>`;
}
