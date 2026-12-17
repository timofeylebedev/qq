// Coffee detail page: stage (pinned pack + facts), story, impressions, sticky buy/out bar, and taste-model moves.
import { page, head } from "./layout.mjs";
import { card, pills, tasteRows, pack } from "./components.mjs";
import { esc, icon, picture, rub, lower, read, href } from "./util.mjs";
import { menu } from "./blocks.mjs";
import { people, peopleLink } from "./people.mjs";

const TASTE = new Map(read("src/data/taste.json").coffees.map((c) => [c.slug, c]));
const CHOOSE = read("src/data/choose.json"), QWORDS = read("data/quiz.json").words;
const GRIND = { "В зернах": "Зерна", "Турка": "Для турки", "Фильтр": "Для фильтра", "Эспрессо": "Для эспрессо" };

export function render(ctx, p) {
  const out = ctx.site.shop.unavailable.includes(p.slug);
  const body = [stage(ctx, p, out), story(p), people(ctx, p), out ? outbar(ctx, p) : buybar(p), next(ctx, p, out)].join("\n");
  return page(ctx, { title: `${p.name} — QQ Coffee`, description: `${p.name}: ${p.short}. ${p.descriptors.join(", ")}.`, main: "product", body });
}

function stage(ctx, p, out = false) {
  const tiles = facts(p);
  return `<section class="pstage" data-stage data-ground="paper" aria-labelledby="product-title"><div class="col"><div class="pstage__grid">
    <div class="pstage__info">
      <div class="pstage__head"><div class="pstage__title"><h1 class="pstage__name" id="product-title" data-typeset="spaces">${esc(p.name)}</h1><p class="pstage__meta">${[p.line, p.type, p.countries.join(", ")].filter(Boolean).map(esc).join(" · ")}</p></div>${peopleLink(ctx, p)}${fitLine(p)}${out ? `<p class="pstage__out">${p.type === "Смесь" ? "Пока нет в наличии" : "Лота пока нет"}, скоро вернётся</p>` : ""}</div>
      <div class="pstage__facts"><ul class="pstage__tiles${tiles.length % 2 ? " pstage__tiles--odd" : ""}" aria-label="О кофе">${tiles.map((t) => `<li class="ptile">${t.title ? `<h2 class="ptile__title">${esc(t.title)}</h2>` : ""}${t.body}</li>`).join("")}</ul>${brew(p)}</div>
    </div>
    <div class="pstage__pin">${pack(p, { size: "hero", eager: true })}</div>
  </div></div></section>`;
}

function fitLine(p) {
  const c = CHOOSE.coffees.find((x) => x.slug === p.slug);
  if (!c) return "";
  const data = { slug: p.slug, roasts: c.roasts, methods: c.methods, names: Object.fromEntries(CHOOSE.methods.map((m) => [m.id, m.ru])), roast: QWORDS.roast, grind: QWORDS.grind };
  return `<p class="pstage__fit" data-fit="${esc(JSON.stringify(data))}" hidden></p>`;
}

function facts(p) {
  const tiles = [], lots = `<ul class="ptile__lots">${p.composition.map((c) => `<li><span>${esc(c.lot)}</span><span>${c.share != null ? c.share + "%" : ""}</span></li>`).join("")}</ul>`;
  if (p.descriptors.length) tiles.push({ title: "Дескрипторы", body: pills(p.descriptors) });
  tiles.push({ title: "Свойства", body: tasteRows(p) });
  if (p.processing) tiles.push({ title: `${p.processing} обработка`, body: `<p class="ptile__text">${p.q ? `Оценка Q — <b>${String(p.q).replace(".", ",")}</b> из 100.` : ""} Как обрабатывают зерно, рассказываем ниже.</p>` });
  else tiles.push({ title: `Смесь ${p.composition.length} лотов`, body: lots });
  tiles.push(p.processing ? { title: p.countries.join(" · ") || "Происхождение", body: lots } : { body: `<p class="ptile__lead">${esc(p.short)}</p>` });
  return tiles;
}

function brew(p) {
  const roasts = p.roasts.map((r) => `${r.use}${r.level ? ", " + lower(r.level) : ""}`).join(" / ");
  const use = p.use.filter((u) => u !== "Вторая кофемолка");
  return `<details class="pbrew"><summary class="pbrew__summary"><h2 class="ptile__title">Как готовить</h2>${icon("chevron-down")}</summary><p class="ptile__text pbrew__text">${roasts ? `Обжарка: ${esc(roasts)}.<br>` : ""}${use.length ? esc(use.join(", ")) + ".<br>" : ""}Помол: ${esc(p.grind.map((g) => lower(GRIND[g] || g)).join(", "))}.</p></details>`;
}

function buybar(p) {
  const opt = (name, caption, list, sel) => menu(name, caption, "radio", list, { checked: sel ?? list[0]?.[0], up: true });
  const grind = p.grind.map((g) => [g, GRIND[g] || g]), roast = p.roasts.map((r) => [r.use, r.level || r.use]);
  const weights = p.weights.map((w) => [w.label, w.label, w.price != null ? ` data-price="${w.price}"` : ""]);
  const def = p.weights.find((w) => w.grams === 200) || p.weights[0];
  return `<form class="buybar" data-buybar data-buy data-tone="ink" data-slug="${p.slug}" action="#" aria-label="Купить ${esc(p.name)}"><div class="col"><div class="buybar__inner"><div class="buybar__cells">${grind.length ? opt("grind", "Помол", grind) : ""}${roast.length ? opt("roast", "Обжарка", roast) : ""}${opt("weight", "Вес", weights, def.label)}<div class="cell cell--qty" role="group" aria-label="Количество"><button type="button" data-step="-1" aria-label="Меньше">${icon("minus-round")}</button><output name="qty" data-qty>1</output><button type="button" data-step="1" aria-label="Больше">${icon("plus-round")}</button></div><output class="cell cell--price" data-price-out${p.pricePlaceholder ? ' title="Цена-заглушка"' : ""}>${rub(def.price)}</output></div><button class="btn buybar__add" type="submit">В корзину</button></div></div></form>`;
}

function story(p) {
  const cols = p.about.length ? p.about : [p.short];
  return `<section class="pstory" data-ground="cloud" aria-labelledby="story-title"><div class="col"><p class="pstory__statement" id="story-title">${esc(p.short)}</p>${picture("farm-drying", "Сушка кофе на африканских кроватях", { sizes: "(min-width: 90em) 1344px, 100vw", cls: "pstory__image" })}<div class="pstory__cols" style="--cols: ${Math.min(cols.length, 3)}">${cols.map((c) => `<p>${esc(c)}</p>`).join("")}</div></div></section>`;
}

function next(ctx, p, out = false) {
  const by = new Map(ctx.products.map((q) => [q.slug, q])), n = TASTE.get(p.slug)?.next;
  if (!n) return "";
  const moves = out ? n.soldOut.moves : n.moves, byId = new Map(moves.map((m) => [m.id, m]));
  const item = (q, list, line) => `<div class="next__item"><p class="next__tag">${list.map(esc).join(" · ")}</p>${card(ctx, q, { size: "third", text: esc(line) })}</div>`;
  const items = [];
  if (out) { const l = n.soldOut.lead, q = by.get(l.slug); if (q) items.push(item(q, ["Ближе всего", ...moves.filter((m) => m.joinsLead).map((m) => m.label)], l.line)); }
  for (const m of moves) if (m.slug && by.has(m.slug) && !m.joinsLead) items.push(item(by.get(m.slug), [m.label, ...(m.also || []).map((a) => (byId.get(a.id) || a).label)], m.line));
  return `<section class="section next${out ? " next--out" : ""}" id="next" data-ground="paper" aria-labelledby="next-title"><div class="col">${head({ title: "Что взять еще", id: "next-title" })}<div class="next__grid" style="--n: ${items.length}">${items.join("")}</div></div></section>`;
}

function outbar(ctx, p) {
  const n = TASTE.get(p.slug)?.next, q = n && ctx.products.find((x) => x.slug === n.soldOut.lead.slug);
  const w = q && (q.weights.find((x) => x.grams === 200) || q.weights[0]);
  return `<div class="buybar buybar--out" data-buybar data-tone="ink"><div class="col"><div class="buybar__inner"><p class="cell buybar__state"><b>Нет в наличии</b><span>Скоро вернётся</span></p>${q ? `<a class="buybar__lead" href="${href(ctx, `coffee/${q.slug}/`)}"><span class="buybar__k">Ближе всего${TASTE.get(p.slug)?.decaf && !TASTE.get(q.slug)?.decaf ? " · с кофеином" : ""}</span><span class="buybar__name">${esc(q.name)}</span><span class="buybar__price">${rub(w.price)}</span>${icon("arrow-right")}</a>` : ""}</div></div></div>`;
}
