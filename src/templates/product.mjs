// Coffee detail page: stage (pinned pack + facts), story, impressions, sticky buy/out bar, and taste-model moves.
import { head, page } from "./layout.mjs";
import { card, pack, pills, tasteRows } from "./components.mjs";
import { esc, href, icon, lower, picture, productMap, read, rub } from "./util.mjs";
import { menu } from "./blocks.mjs";
import { people, peopleLink } from "./people.mjs";

const TASTE_BY_SLUG = new Map(read("src/data/taste.json").coffees.map((c) => [c.slug, c]));
const CHOOSE_BY_SLUG = new Map(read("src/data/choose.json").coffees.map((c) => [c.slug, c]));
const GRIND_LABEL = {
  "В зернах": "Зерна",
  Турка: "Для турки",
  Фильтр: "Для фильтра",
  Эспрессо: "Для эспрессо"
};

export function render(ctx, product) {
  const soldOut = ctx.site.shop.unavailable.includes(product.slug);
  const body = [
    stageSection(ctx, product, soldOut),
    storySection(product),
    people(ctx, product),
    soldOut ? outBar(ctx, product) : buyBar(product),
    nextSection(ctx, product, soldOut)
  ].join("\n");

  return page(ctx, {
    title: `${product.name} — QQ Coffee`,
    description: `${product.name}: ${product.short}. ${product.descriptors.join(", ")}.`,
    main: "product",
    expect: "#product-title",
    body
  });
}

function stageSection(ctx, product, soldOut) {
  const tiles = factTiles(product);
  const metaLine = [product.line, product.type, product.countries.join(", ")].filter(Boolean).map(esc).join(" · ");
  const outPill = soldOut
    ? `<p class="pstage__out">${product.type === "Смесь" ? "Пока нет в наличии" : "Лота пока нет"}, скоро вернётся</p>`
    : "";
  const tilesHtml = tiles
    .map((tile) => `<li class="ptile">${tile.title ? `<h2 class="ptile__title">${esc(tile.title)}</h2>` : ""}${tile.body}</li>`)
    .join("");

  return `<section class="pstage" data-stage data-ground="paper" aria-labelledby="product-title"><div class="col"><div class="pstage__grid">
    <div class="pstage__info">
      <div class="pstage__head">
        <div class="pstage__title"><h1 class="pstage__name" id="product-title" data-typeset="spaces">${esc(product.name)}</h1><p class="pstage__meta">${metaLine}</p></div>
        ${peopleLink(ctx, product)}${fitDataMarker(product)}${outPill}
      </div>
      <div class="pstage__facts"><ul class="pstage__tiles${tiles.length % 2 ? " pstage__tiles--odd" : ""}" aria-label="О кофе">${tilesHtml}</ul>${brewDetails(product)}</div>
    </div>
    <div class="pstage__pin">${pack(product, { size: "hero", eager: true })}</div>
  </div></div></section>`;
}

function fitDataMarker(product) {
  const entry = CHOOSE_BY_SLUG.get(product.slug);
  if (!entry) return "";
  const data = { slug: product.slug, methods: entry.methods };
  return `<p class="pstage__fit" data-fit="${esc(JSON.stringify(data))}" hidden></p>`;
}

function factTiles(product) {
  const tiles = [];
  const lotsHtml = `<ul class="ptile__lots">${product.composition
    .map((lot) => `<li><span>${esc(lot.lot)}</span><span>${lot.share != null ? `${lot.share}%` : ""}</span></li>`)
    .join("")}</ul>`;

  if (product.descriptors.length) tiles.push({ title: "Дескрипторы", body: pills(product.descriptors) });
  tiles.push({ title: "Свойства", body: tasteRows(product) });
  if (product.processing) {
    const qNote = product.q ? `Оценка Q — <b>${String(product.q).replace(".", ",")}</b> из 100. ` : "";
    tiles.push({
      title: `${product.processing} обработка`,
      body: `<p class="ptile__text">${qNote}Как обрабатывают зерно, рассказываем ниже.</p>`
    });
  } else {
    tiles.push({ title: `Смесь ${product.composition.length} лотов`, body: lotsHtml });
  }
  tiles.push(
    product.processing
      ? { title: product.countries.join(" · ") || "Происхождение", body: lotsHtml }
      : { body: `<p class="ptile__lead">${esc(product.short)}</p>` }
  );
  return tiles;
}

function brewDetails(product) {
  const roasts = product.roasts.map((r) => `${r.use}${r.level ? ", " + lower(r.level) : ""}`).join(" / ");
  const uses = product.use.filter((u) => u !== "Вторая кофемолка");
  const grinds = product.grind.map((g) => lower(GRIND_LABEL[g] || g)).join(", ");
  return (
    `<details class="pbrew"><summary class="pbrew__summary"><h2 class="ptile__title">Как готовить</h2>${icon("chevron-down")}</summary>` +
    `<p class="ptile__text pbrew__text">${roasts ? `Обжарка: ${esc(roasts)}.<br>` : ""}${uses.length ? `${esc(uses.join(", "))}.<br>` : ""}Помол: ${esc(grinds)}.</p></details>`
  );
}

function buyBar(product) {
  const optionMenu = (name, caption, list, selected) =>
    menu(name, caption, "radio", list, { checked: selected ?? list[0]?.[0], up: true });
  const grinds = product.grind.map((g) => [g, GRIND_LABEL[g] || g]);
  const roasts = product.roasts.map((r) => [r.use, r.level || r.use]);
  const weights = product.weights.map((w) => [w.label, w.label, w.price != null ? ` data-price="${w.price}"` : ""]);
  const defaultWeight = product.weights.find((w) => w.grams === 200) || product.weights[0];

  return (
    `<form class="buybar" data-buybar data-buy data-tone="ink" data-slug="${esc(product.slug)}" action="#" aria-label="Купить ${esc(product.name)}">` +
    `<div class="col"><div class="buybar__inner"><div class="buybar__cells">` +
    `${grinds.length ? optionMenu("grind", "Помол", grinds) : ""}` +
    `${roasts.length ? optionMenu("roast", "Обжарка", roasts) : ""}` +
    `${optionMenu("weight", "Вес", weights, defaultWeight?.label)}` +
    `<div class="cell cell--qty" role="group" aria-label="Количество">` +
    `<button type="button" data-step="-1" aria-label="Меньше">${icon("minus-round")}</button>` +
    `<output name="qty" data-qty>1</output>` +
    `<button type="button" data-step="1" aria-label="Больше">${icon("plus-round")}</button></div>` +
    `<output class="cell cell--price" data-price-out${product.pricePlaceholder ? ' title="Цена-заглушка"' : ""}>${rub(defaultWeight?.price)}</output>` +
    `</div><button class="btn buybar__add" type="submit">В корзину</button></div></div></form>`
  );
}

function storySection(product) {
  const paragraphs = product.about.length ? product.about : [product.short];
  return (
    `<section class="pstory" data-ground="cloud" aria-labelledby="story-title"><div class="col">` +
    `<p class="pstory__statement" id="story-title">${esc(product.short)}</p>` +
    `${picture("farm-drying", "Сушка кофе на африканских кроватях", { sizes: "(min-width: 90em) 1344px, 100vw", cls: "pstory__image" })}` +
    `<div class="pstory__cols" style="--cols: ${Math.min(paragraphs.length, 3)}">${paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}</div>` +
    `</div></section>`
  );
}

function nextSection(ctx, product, soldOut) {
  const bySlug = productMap(ctx.products);
  const nextData = TASTE_BY_SLUG.get(product.slug)?.next;
  if (!nextData) return "";

  const moves = soldOut ? nextData.soldOut.moves : nextData.moves;
  const moveById = new Map(moves.map((m) => [m.id, m]));
  const renderItem = (target, labels, line) =>
    `<div class="next__item"><p class="next__tag">${labels.map(esc).join(" · ")}</p>${card(ctx, target, { size: "third", text: line })}</div>`;

  const items = [];
  if (soldOut) {
    const lead = nextData.soldOut.lead;
    const leadProduct = bySlug.get(lead.slug);
    if (leadProduct) {
      const labels = ["Ближе всего", ...moves.filter((m) => m.joinsLead).map((m) => m.label)];
      items.push(renderItem(leadProduct, labels, lead.line));
    }
  }
  for (const move of moves) {
    if (!move.slug || !bySlug.has(move.slug) || move.joinsLead) continue;
    const labels = [move.label, ...(move.also || []).map((a) => (moveById.get(a.id) || a).label)];
    items.push(renderItem(bySlug.get(move.slug), labels, move.line));
  }

  return `<section class="section next${soldOut ? " next--out" : ""}" id="next" data-ground="paper" aria-labelledby="next-title"><div class="col">${head({ title: "Что взять еще", id: "next-title" })}<div class="next__grid" style="--n: ${items.length}">${items.join("")}</div></div></section>`;
}

function outBar(ctx, product) {
  const nextData = TASTE_BY_SLUG.get(product.slug)?.next;
  const lead = nextData && ctx.products.find((p) => p.slug === nextData.soldOut.lead.slug);
  const weight = lead && (lead.weights.find((w) => w.grams === 200) || lead.weights[0]);
  const caffTag = TASTE_BY_SLUG.get(product.slug)?.decaf && !TASTE_BY_SLUG.get(lead?.slug)?.decaf ? " · с кофеином" : "";

  const leadLink = lead
    ? `<a class="buybar__lead" href="${href(ctx, `coffee/${lead.slug}/`)}"><span class="buybar__k">Ближе всего${caffTag}</span><span class="buybar__name">${esc(lead.name)}</span><span class="buybar__price">${rub(weight?.price)}</span>${icon("arrow-right")}</a>`
    : "";

  return `<div class="buybar buybar--out" data-buybar data-tone="ink"><div class="col"><div class="buybar__inner"><p class="cell buybar__state"><b>Нет в наличии</b><span>Скоро вернётся</span></p>${leadLink}</div></div></div>`;
}
