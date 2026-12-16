// The home page: hero with the roast countdown, the special offers, new arrivals, «Подобрать кофе», recommended,
// business («QQ Coffee для бизнеса», after «Рекомендуем»: Tim, 16 Dec), the two image blocks, facts.
import { page, head, arrows } from "./layout.mjs";
import { card, pills, tasteChart, cardText, photoOf } from "./components.mjs";
import { esc, icon, href, picture, cls, heroVideo } from "./util.mjs";
import { digitsSVG } from "../../build/digits.mjs";

export function render(ctx) {
  const { site, products } = ctx;
  const bySlug = new Map(products.map((p) => [p.slug, p]));

  // new arrivals: tagged «Новинка» first, then the newest
  const fresh = [...products].sort((a, b) => (b.tags.includes("Новинка") - a.tags.includes("Новинка")) || String(b.created).localeCompare(String(a.created)))
    .slice(0, site.featured.count);
  const recommended = site.recommended.slugs.map((s) => bySlug.get(s)).filter(Boolean);

  const body = [hero(ctx), promo(ctx), featured(ctx, fresh), pick(ctx), recs(ctx, recommended), business(ctx), ...site.approach.map((b) => (b.wall ? wallBlock(ctx, b) : imageBlock(ctx, b))), facts(ctx)].join("\n");
  return page(ctx, {
    title: "QQ Coffee — кофе свежей обжарки",
    description: "QQ Coffee — обжарщик спешелти-кофе: свежая обжарка каждый будний день, доставка по Москве и России.",
    ground: "black", main: "home", body
  });
}

// The hero: the looped video (heroVideo), the title, the roast countdown and three links. The countdown and the links stand in a dock
// at the foot of the photo; their three parts each (the day and the time, the digits, the caption; «Каталог»,
// «Бизнесу», «Контакты») line up: in three shared rows from L (the title beside them) and below M, in three shared
// columns between M and L. From L the title is the first of three cells in a row; below L it stands at the top of
// the section, two words a line at most. The digits are QQ Digits drawn as SVG segments (build/digits.mjs), all
// unlit until the script lights them (scripts/digits.js).
function hero(ctx) {
  const { hero, roast } = ctx.site;
  const data = esc(JSON.stringify({ days: roast.days, hour: roast.hour, tz: roast.timezoneOffset }));
  return `<section class="${heroCls(ctx)}" data-hero data-ground="black" aria-labelledby="hero-title">
  ${heroVideo("hero__bg")}
  ${audience(ctx, "")}
  <div class="hero__info">
    <div class="col"><div class="hero__grid">
      ${heroHead(ctx, "", `<h1 class="hero__title" id="hero-title" data-hero-title>${esc(hero.title)}</h1>`)}
      <div class="hero__dock">
        ${heroAbove(ctx, "")}
        <div class="hero__roast" data-roast="${data}">
          <p class="hero__now" data-hero-part><span data-roast-day>&nbsp;</span><span class="hero__clock" data-roast-clock>&nbsp;</span>
            <button class="hero__info-btn" type="button" aria-expanded="false" aria-controls="roast-note" aria-label="Как мы обжариваем" data-toggle>${icon("info")}</button></p>
          <p class="hero__count" data-hero-part><span class="sr"><span data-roast-say>Следующая обжарка через </span><span data-roast-count>00:00:00</span></span>${digitsSVG("00:00:00", { lit: false })}<span class="hero__date" data-roast-date hidden></span></p>
          <p class="hero__caption" aria-hidden="true" data-hero-part>До ближайшей обжарки</p>
          <p class="hero__note" id="roast-note" data-reveal><span>Обжариваем по будням в ${roast.hour}:00 по Москве. Заказ, оформленный до обжарки, уходит в неё.</span></p>
        </div>
        <ul class="hero__links">${hero.links.map(([t, to, ic]) => `<li data-hero-part><a class="hero__link"${to ? ` href="${href(ctx, to)}"` : ""}><span>${esc(t)}</span>${icon(ic)}</a></li>`).join("")}</ul>
      </div>
    </div></div>
  </div>
</section>`;
}

// Who the page is for: a switch of two cells, «Покупателям» (the home page) and «Бизнесу» (the business page), the
// current one filled (the site's .seg, as links). Both heroes share it, so either page is one press from the other.
// data/site.json audience: look "button" (only the other page, a lavender button with ↗: the site's), "glass" (our
// black at half, blurred, the current cell lavender) or plain (black and white); place "above" (a gutter over the
// bottom block's line, at its left: the site's), "top" (the hero's top left) or "cell" (from L at the top of the
// row's first cell, above the title; below L above the title).
const AUD = (ctx) => ctx.site.audience || {};
function audNav(ctx, here) {
  const items = [["Покупателям", ""], ["Бизнесу", "business/"]];
  // look "button": only the other page, one lavender button with ↗ (Tim, 16 Dec)
  if (AUD(ctx).look === "button") {
    const [t, to] = items.find(([, to]) => to !== here);
    return `<a class="aud-go" href="${href(ctx, to)}"><span>${esc(t)}</span>${icon("arrow-out")}</a>`;
  }
  return `<nav class="${cls("aud", AUD(ctx).look === "glass" && "aud--glass")}" aria-label="Для кого">${items.map(([t, to]) =>
    `<a class="aud__item" href="${to === here ? "#main" : href(ctx, to)}"${to === here ? ' aria-current="page"' : ""}>${esc(t)}</a>`).join("")}</nav>`;
}
// the switch at the hero's top (place "top"; nothing for the others)
export function audience(ctx, here) {
  return (AUD(ctx).place || "top") !== "top" ? "" : `<div class="hero__top"><div class="col">${audNav(ctx, here)}</div></div>`;
}
// the title, with the switch above it in one block for place "cell"
export function heroHead(ctx, here, title) {
  return AUD(ctx).place === "cell" ? `<div class="hero__head"><div class="hero__aud">${audNav(ctx, here)}</div>${title}</div>` : title;
}
// the switch just over the bottom block (place "above"): the dock's first child, placed by CSS
export function heroAbove(ctx, here) {
  return AUD(ctx).place === "above" ? `<div class="hero__above">${audNav(ctx, here)}</div>` : "";
}
export const heroCls = (ctx, ...c) => cls("hero", ...c, AUD(ctx).place === "cell" && "hero--cell", AUD(ctx).place === "above" && "hero--above");

// The special offers (Tim, 15 Dec: option E «Истории» of the offers canvas), right after the hero, first in the white
// run of the offers, the new arrivals, «Кофе по вашему вкусу» and «Рекомендуем»: a box on the column (not the full
// width) in which each offer in turn fills the whole box, as in stories. A photo fills it, the words at its foot over
// the offer's eased fade (from L the fade runs from the right, the words on the left); a render on transparency (the
// floating packs) stands on the ink, on the right from L, above the words below it. Each offer's words are the earlier
// block's: the eyebrow in lavender, the offer, until when, then the code (a press copies it: ui.js [data-copy]) and the
// arrow button of the blocks below («Наш подход →»), filled white (Tim, 16 Dec). Across the top a segment per offer fills as its time runs, and the pause; from L, for a mouse, the
// arrows in the foot's corner. The offers lie in one cell; only the current one is shown (the others are data-off and
// inert); scripts/offers.js turns them. data/site.json promo (PLACEHOLDER offers); with promo.show false the block is
// not written, and one offer stands still with no segments.
// an offer's title: the space between a sum and ₽ held and drawn at half its width (Tim, 16 Dec: «2490 ₽»)
const money = (t) => esc(t).replace(/(\d)[ \u00a0]₽/g, '$1<span class="deal__half">\u00a0</span>₽');
function promo(ctx) {
  const o = ctx.site.promo;
  if (!o?.show || !o.offers?.length) return "";
  const many = o.offers.length > 1;
  const slide = (f, i) => `<article class="deal${f.render ? " deal--render" : ""}" data-tone="${f.render ? "ink" : "black"}" data-offer aria-roledescription="слайд" aria-label="${i + 1} из ${o.offers.length}"${i ? " data-off inert" : ""}>
      ${picture(f.pic, "", { sizes: f.render ? "(min-width: 64em) 50vw, 100vw" : "(min-width: 95em) 1520px, 100vw", cls: "deal__pic", decorative: true })}
      <div class="deal__words">
        <p class="deal__eyebrow">${esc(f.eyebrow)}</p>
        <h3 class="deal__title">${money(f.title)}</h3>
        <p class="deal__until">${esc(f.until)}</p>
        <div class="deal__actions">
          ${f.code ? `<button class="deal__code" type="button" data-copy="${esc(f.code)}" aria-label="Скопировать промокод ${esc(f.code)}"><span class="deal__label">Промокод</span><span class="deal__value">${esc(f.code)}</span>${icon("copy")}</button>` : ""}
          <a class="btn-arrow btn-arrow--light" href="${href(ctx, f.action[1])}"><span class="btn-arrow__label">${esc(f.action[0])}</span>${icon("arrow-right")}</a>
        </div>
      </div>
    </article>`;
  const top = many ? `<div class="deals__top">
      <div class="deals__segs" role="group" aria-label="Предложения">${o.offers.map((f, i) => `<button class="deals__seg" type="button" data-offer-go="${i}" aria-label="${i + 1}: ${esc(f.short)}"${i ? "" : ' aria-current="true"'}><span></span></button>`).join("")}</div>
      <button class="deals__hold" type="button" data-offers-hold aria-pressed="false" aria-label="Остановить смену предложений">${icon("pause", 'class="deals__on"')}${icon("play", 'class="deals__off"')}</button>
    </div>` : "";
  const side = many ? `<div class="deals__side" data-tone="black"><div class="arrows" role="group" aria-label="Предложения">
      <button class="arrows__btn" type="button" data-offer-step="-1" aria-label="Назад">${icon("arrow-left")}</button>
      <button class="arrows__btn" type="button" data-offer-step="1" aria-label="Вперёд">${icon("arrow-right")}</button>
    </div></div>` : "";
  return `<section class="section section--first promo" data-ground="paper"${many ? ' aria-roledescription="карусель"' : ""} aria-labelledby="promo-title">
  <div class="col">
    <h2 class="sr" id="promo-title">Специальные предложения</h2>
    <div class="deals"${many ? " data-offers" : ""}>
    ${top}
    ${o.offers.map(slide).join("\n    ")}
    ${side}
    </div>
  </div>
</section>`;
}

// New arrivals: one coffee at a time, a text square and a photo square, turned like the pages of a magazine
// (scripts/curl.js). Every slide shows a photo: the coffee's own (site.json photos), else one of the section's
// stand-ins in turn (featured.photos, a placeholder). The whole slide is the link to the coffee. The slides lie on one
// another; only the current one is shown (the others are data-off and inert). The pager of numbers stands in the
// middle of the head (below M between the arrows).
function featured(ctx, list) {
  const pager = `<div class="pager" role="group" aria-label="Новинки по одной">${list.map((p, i) => `<button class="pager__dot" type="button" data-go="${i}" aria-label="${i + 1}: ${esc(p.name)}"${i === 0 ? ' aria-current="true"' : ""}>${i + 1}</button>`).join("")}</div>`;
  const spare = ctx.site.featured.photos || [];
  let k = 0;
  const slides = list.map((p, i) => {
    const photo = photoOf(ctx, p) || spare[k++ % spare.length];
    return `<article class="featured__slide" data-slide aria-roledescription="слайд" aria-label="${i + 1} из ${list.length}"${i ? " data-off inert" : ""}>
      <div class="featured__text">
        <div class="featured__intro">
          <h3 class="featured__name"><a href="${href(ctx, `coffee/${p.slug}/`)}">${esc(p.name)}</a></h3>
          <p class="featured__about">${esc(p.about[0] || cardText(p))}</p>
        </div>
        <div class="featured__facts">
          ${tasteChart(p.taste)}
          ${pills(p.descriptors)}
        </div>
      </div>
      <div class="featured__media">${picture(photo[0], photo[1], { sizes: "(min-width: 64em) 50vw, 100vw", decorative: true })}<p class="featured__caption">${esc(p.short)}</p></div>
    </article>`;
  }).join("\n    ");
  return `<section class="section section--after-tight featured" data-ground="paper" aria-labelledby="featured-title">
  <div class="col">
    ${head({ title: ctx.site.featured.title, id: "featured-title", middle: pager, aside: arrows("Новинки", "featured") })}
    <div class="featured__track" data-curl="featured">
    ${slides}
    </div>
  </div>
</section>`;
}

// «Кофе по вашему вкусу» (Tim, 10 Dec), after the new arrivals: a box in the titles' ink (#2d2f33, as the offer) on the column (not the full width), the
// title on the left and «Подобрать» on the right; the whole box is one link that opens the quiz, the catalogue's dialog
// (catalog/?quiz; decision quiz). The button is its picture of a control, not a second link.
function pick(ctx) {
  const t = ctx.site.pick;
  return `<section class="section section--after-tight pick" data-ground="paper" aria-labelledby="pick-title">
  <div class="col"><a class="pick__box" data-tone="ink" href="${href(ctx, "catalog/?quiz")}">
    <h2 class="pick__title" id="pick-title">${esc(t.title)}</h2>
    <span class="btn btn--light pick__go" aria-hidden="true">${esc(t.action)}</span>
  </a></div>
</section>`;
}

function recs(ctx, list) {
  return `<section class="section section--after-tight" data-ground="paper" aria-labelledby="recs-title">
  <div class="col">
    ${head({ title: ctx.site.recommended.title, id: "recs-title", aside: arrows("Рекомендуем", "recs") })}
    <div class="reel" data-slider="recs" tabindex="-1">
      ${list.map((p) => card(ctx, p)).join("\n      ")}
    </div>
  </div>
</section>`;
}

// The title is not typeset: «Как⍽мы⍽раскрываем» was wider than the column at 280–320 and with 24px text; the holds
// that fit are typed in data/site.json (no-break spaces, which data-typeset="off" keeps).
export function imageBlock(ctx, b) {
  return `<section class="${cls("story", `story--${b.theme}`)}" data-ground="${b.theme === "dark" ? "black" : "paper"}" id="${b.id}" aria-labelledby="${b.id}-title">
  <div class="col"><div class="story__col">
    <div class="story__text">
      <h2 class="story__title" id="${b.id}-title" data-typeset="off">${esc(b.title)}</h2>
      <a class="btn-arrow" href="${href(ctx, b.action[1])}"><span class="btn-arrow__label">${esc(b.action[0])}</span>${icon("arrow-right")}</a>
    </div>
    ${picture(b.image[0], b.image[1], { sizes: "(min-width: 48em) 55vw, 100vw", cls: "story__image" })}
  </div></div>
</section>`;
}

// «Кто мы» (option D2 «Колонки» of the reference-grid canvas, Tim, 16 Dec): the title is the wall's first cell, two
// cells wide; the other cells are columns of square cards (the facts, the team, the work), each column a belt that
// moves up one cell at a time, one column after another (scripts/wall.js). From L four columns (two under the title,
// two beside it), below L two under the title: both sets are written, the container step shows one. A column lists
// its cards once, the first ones in view; the rest wait below, inside the column's clip.
function wallBlock(ctx, b) {
  const w = b.wall;
  const card = (key) => {
    const c = w.cards[key];
    if (c.fact) {
      const [ey, n, unit, short, long] = c.fact;
      return `<div class="wall__card wall__fact"><p class="wall__ey">${esc(ey)}</p><div><p class="wall__num">${esc(n)}${unit ? `<small>${esc(unit)}</small>` : ""}</p>` +
        `<p class="wall__text"><span class="wall__short">${esc(short)}</span><span class="wall__long">${esc(long)}</span></p></div></div>`;
    }
    const [name, alt] = c.photo;
    const cap = c.name ? `<b>${esc(c.name)}</b><span>${esc(c.role)}</span>` : `<span>${esc(c.text)}</span>`;
    return `<figure class="wall__card wall__photo">${picture(name, alt, { sizes: "(min-width: 64em) 25vw, 50vw", cls: "wall__pic" })}<figcaption class="wall__cap">${cap}</figcaption></figure>`;
  };
  const belts = (set) => w.columns[set].map((col, i) =>
    `<div class="wall__belt" data-set="${set}" data-col="${i + 1}" data-wall-belt><div class="wall__strip">${col.map(card).join("")}</div></div>`).join("\n      ");
  return `<section class="${cls("story", "story--wall")}" data-ground="paper" id="${b.id}" aria-labelledby="${b.id}-title">
  <div class="col"><div class="wall" data-wall>
    <div class="wall__head">
      <h2 class="story__title" id="${b.id}-title" data-typeset="off">${esc(b.title)}</h2>
      <a class="btn-arrow" href="${href(ctx, b.action[1])}"><span class="btn-arrow__label">${esc(b.action[0])}</span>${icon("arrow-right")}</a>
    </div>
    <span class="wall__size" aria-hidden="true"></span>
      ${belts("wide")}
      ${belts("narrow")}
  </div></div>
</section>`;
}

function business(ctx) {
  const b = ctx.site.business;
  return `<section class="section business" data-ground="ink" id="business" aria-labelledby="business-title">
  <div class="col">
    ${head({ title: b.title, id: "business-title", center: true, lead: b.lead })}
    <div class="business__cards">
      ${b.cards.map((c) => `<article class="bcard">
        ${picture(c.image[0], c.image[1], { sizes: "(min-width: 48em) 50vw, 100vw", cls: "bcard__image" })}
        <div class="bcard__info">
          <div class="bcard__head">
            <h3 class="bcard__title"><a href="${href(ctx, c.href)}">${esc(c.title)}</a></h3>
            <span class="bcard__go" aria-hidden="true">${icon("arrow-right")}</span>
          </div>
          <p class="bcard__text">${esc(c.text)}</p>
        </div>
      </article>`).join("\n      ")}
    </div>
  </div>
</section>`;
}

// The three info blocks (roasting, payment, delivery). A block is one button: it grows into a modal with more about
// it, and the modal steps to the other two (scripts/facts.js). One <dialog> holds the three, one shown at a time,
// and one row of steps under them: stepping changes its words, never moves it (Tim, round 7).
// «{hour}» in a text is the roast hour, «{roast}» the live line about the next roast (scripts/roast.js).
function facts(ctx) {
  const { facts: list, roast } = ctx.site;
  const cfg = esc(JSON.stringify({ days: roast.days, hour: roast.hour, tz: roast.timezoneOffset }));
  const say = (t) => t === "{roast}" ? `<p data-roast="${cfg}"><span data-roast-in>Ближайшая обжарка — по будням в ${roast.hour}:00.</span></p>` : `<p>${esc(t.replace("{hour}", roast.hour))}</p>`;
  const n = list.length;
  const panels = list.map((f, i) => {
    return `<article class="fmodal__panel" id="fact-${i}" data-fact-panel="${i}" aria-labelledby="fact-${i}-title" data-off inert>
      <div class="fmodal__body">
        <span class="fmodal__icon" data-morph="icon">${icon(f.icon)}</span>
        <h2 class="fmodal__title" id="fact-${i}-title" data-morph="title">${esc(f.title)}</h2>
        <div class="fmodal__text">${f.more.map(say).join("")}</div>
      </div>
    </article>`;
  }).join("\n    ");
  return `<section class="facts" data-ground="paper" aria-label="Как мы работаем">
  <div class="col"><ul class="facts__list">
    ${list.map((f, i) => `<li class="fact">
      <button class="fact__open" type="button" aria-haspopup="dialog" aria-controls="facts-modal" data-fact="${i}">
        <span class="fact__icon" data-morph="icon">${icon(f.icon)}</span>
        <span class="fact__title" data-morph="title">${esc(f.title)}</span>
        <span class="fact__more" aria-hidden="true" data-morph="plus">${icon("plus")}</span>
      </button>
    </li>`).join("\n    ")}
  </ul></div>
  <dialog class="fmodal" id="facts-modal" data-facts-modal data-ground="paper" aria-labelledby="fact-0-title">
    <div class="fmodal__dim"></div>
    <div class="fmodal__box" tabindex="-1" autofocus>
      <div class="fmodal__ground"></div>
      <button class="fmodal__close" type="button" aria-label="Закрыть" data-fact-close><span data-morph="plus">${icon("plus")}</span></button>
      ${panels}
      <nav class="fmodal__nav" aria-label="Другие блоки" data-shorts="${esc(JSON.stringify(list.map((f) => f.short)))}">
        <button class="fmodal__step" type="button" data-fact-go="${n - 1}">${icon("chevron-left")}<span data-step-label>${esc(list[n - 1].short)}</span></button>
        <button class="fmodal__step" type="button" data-fact-go="${1 % n}"><span data-step-label>${esc(list[1 % n].short)}</span>${icon("chevron-right")}</button>
      </nav>
    </div>
  </dialog>
</section>`;
}
