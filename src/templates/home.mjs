// Home page: hero with countdown, special offers, new arrivals, quiz banner, recommendations, business, approach/wall, facts.
import { page, head, arrows } from "./layout.mjs";
import { card, pills, tasteChart, cardText, photoOf } from "./components.mjs";
import { esc, icon, href, picture, cls, heroVideo, roastCfg } from "./util.mjs";
import { digitsSVG } from "../../build/digits.mjs";

export const heroAbove = (ctx, here) => {
  const [t, to] = [["Покупателям", ""], ["Бизнесу", "business/"]].find(([, p]) => p !== here);
  return `<div class="hero__above"><a class="aud-go" href="${href(ctx, to)}"><span>${esc(t)}</span>${icon("arrow-out")}</a></div>`;
};

export function render(ctx) {
  const { site, products } = ctx, bySlug = new Map(products.map((p) => [p.slug, p]));
  const fresh = [...products].sort((a, b) => (b.tags.includes("Новинка") - a.tags.includes("Новинка")) || String(b.created).localeCompare(String(a.created))).slice(0, site.featured.count);
  const recs = site.recommended.slugs.map((s) => bySlug.get(s)).filter(Boolean);
  const body = [hero(ctx), promo(ctx), featured(ctx, fresh), pick(ctx), recsBlock(ctx, recs), business(ctx), ...site.approach.map((b) => (b.wall ? wallBlock(ctx, b) : imageBlock(ctx, b))), facts(ctx)].join("\n");
  return page(ctx, { title: "QQ Coffee — кофе свежей обжарки", description: "QQ Coffee — обжарщик спешелти-кофе: свежая обжарка каждый будний день, доставка по Москве и России.", ground: "black", main: "home", body });
}

function hero(ctx) {
  const { hero: h, roast } = ctx.site;
  return `<section class="hero hero--above" data-hero data-ground="black" aria-labelledby="hero-title">
  ${heroVideo("hero__bg")}
  <div class="hero__info"><div class="col"><div class="hero__grid">
    <h1 class="hero__title" id="hero-title" data-hero-title>${esc(h.title)}</h1>
    <div class="hero__dock">
      ${heroAbove(ctx, "")}
      <div class="hero__roast" data-roast="${roastCfg(ctx.site)}">
        <p class="hero__now" data-hero-part><span data-roast-day>&nbsp;</span><span class="hero__clock" data-roast-clock>&nbsp;</span><button class="hero__info-btn" type="button" aria-expanded="false" aria-controls="roast-note" aria-label="Как мы обжариваем" data-toggle>${icon("info")}</button></p>
        <p class="hero__count" data-hero-part><span class="sr"><span data-roast-say>Следующая обжарка через </span><span data-roast-count>00:00:00</span></span>${digitsSVG("00:00:00", { lit: false })}<span class="hero__date" data-roast-date hidden></span></p>
        <p class="hero__caption" aria-hidden="true" data-hero-part>До ближайшей обжарки</p>
        <p class="hero__note" id="roast-note" data-reveal><span>Обжариваем по будням в ${roast.hour}:00 по Москве. Заказ, оформленный до обжарки, уходит в неё.</span></p>
      </div>
      <ul class="hero__links">${h.links.map(([t, to, ic]) => `<li data-hero-part><a class="hero__link"${to ? ` href="${href(ctx, to)}"` : ""}><span>${esc(t)}</span>${icon(ic)}</a></li>`).join("")}</ul>
    </div>
  </div></div></div>
</section>`;
}

const money = (t) => esc(t).replace(/(\d)[ \u00a0]₽/g, '$1<span class="deal__half">\u00a0</span>₽');
function promo(ctx) {
  const o = ctx.site.promo;
  if (!o?.show || !o.offers?.length) return "";
  const many = o.offers.length > 1;
  const slides = o.offers.map((f, i) => `<article class="deal${f.render ? " deal--render" : ""}" data-tone="${f.render ? "ink" : "black"}" data-offer aria-roledescription="слайд" aria-label="${i + 1} из ${o.offers.length}"${i ? " data-off inert" : ""}>${picture(f.pic, "", { sizes: f.render ? "(min-width: 64em) 50vw, 100vw" : "(min-width: 95em) 1520px, 100vw", cls: "deal__pic", decorative: true })}<div class="deal__words"><p class="deal__eyebrow">${esc(f.eyebrow)}</p><h3 class="deal__title">${money(f.title)}</h3><p class="deal__until">${esc(f.until)}</p><div class="deal__actions">${f.code ? `<button class="deal__code" type="button" data-copy="${esc(f.code)}" aria-label="Скопировать промокод ${esc(f.code)}"><span class="deal__label">Промокод</span><span class="deal__value">${esc(f.code)}</span>${icon("copy")}</button>` : ""}<a class="btn-arrow btn-arrow--light" href="${href(ctx, f.action[1])}"><span class="btn-arrow__label">${esc(f.action[0])}</span>${icon("arrow-right")}</a></div></div></article>`).join("");
  const top = many ? `<div class="deals__top"><div class="deals__segs" role="group" aria-label="Предложения">${o.offers.map((f, i) => `<button class="deals__seg" type="button" data-offer-go="${i}" aria-label="${i + 1}: ${esc(f.short)}"${i ? "" : ' aria-current="true"'}><span></span></button>`).join("")}</div><button class="deals__hold" type="button" data-offers-hold aria-pressed="false" aria-label="Остановить смену предложений">${icon("pause", 'class="deals__on"')}${icon("play", 'class="deals__off"')}</button></div>` : "";
  const side = many ? `<div class="deals__side" data-tone="black"><div class="arrows" role="group" aria-label="Предложения"><button class="arrows__btn" type="button" data-offer-step="-1" aria-label="Назад">${icon("arrow-left")}</button><button class="arrows__btn" type="button" data-offer-step="1" aria-label="Вперёд">${icon("arrow-right")}</button></div></div>` : "";
  return `<section class="section section--first promo" data-ground="paper"${many ? ' aria-roledescription="карусель"' : ""} aria-labelledby="promo-title"><div class="col"><h2 class="sr" id="promo-title">Специальные предложения</h2><div class="deals"${many ? " data-offers" : ""}>${top}${slides}${side}</div></div></section>`;
}

function featured(ctx, list) {
  const pager = `<div class="pager" role="group" aria-label="Новинки по одной">${list.map((p, i) => `<button class="pager__dot" type="button" data-go="${i}" aria-label="${i + 1}: ${esc(p.name)}"${i === 0 ? ' aria-current="true"' : ""}>${i + 1}</button>`).join("")}</div>`;
  const spare = ctx.site.featured.photos || []; let k = 0;
  const slides = list.map((p, i) => {
    const ph = photoOf(ctx, p) || spare[k++ % spare.length];
    return `<article class="featured__slide" data-slide aria-roledescription="слайд" aria-label="${i + 1} из ${list.length}"${i ? " data-off inert" : ""}><div class="featured__text"><div class="featured__intro"><h3 class="featured__name"><a href="${href(ctx, `coffee/${p.slug}/`)}">${esc(p.name)}</a></h3><p class="featured__about">${esc(p.about[0] || cardText(p))}</p></div><div class="featured__facts">${tasteChart(p.taste)}${pills(p.descriptors)}</div></div><div class="featured__media">${picture(ph[0], ph[1], { sizes: "(min-width: 64em) 50vw, 100vw", decorative: true })}<p class="featured__caption">${esc(p.short)}</p></div></article>`;
  }).join("");
  return `<section class="section section--after-tight featured" data-ground="paper" aria-labelledby="featured-title"><div class="col">${head({ title: ctx.site.featured.title, id: "featured-title", middle: pager, aside: arrows("Новинки", "featured") })}<div class="featured__track" data-curl="featured">${slides}</div></div></section>`;
}

const pick = (ctx) => `<section class="section section--after-tight pick" data-ground="paper" aria-labelledby="pick-title"><div class="col"><a class="pick__box" data-tone="ink" href="${href(ctx, "catalog/?quiz")}"><h2 class="pick__title" id="pick-title">${esc(ctx.site.pick.title)}</h2><span class="btn btn--light pick__go" aria-hidden="true">${esc(ctx.site.pick.action)}</span></a></div></section>`;
const recsBlock = (ctx, list) => `<section class="section section--after-tight" data-ground="paper" aria-labelledby="recs-title"><div class="col">${head({ title: ctx.site.recommended.title, id: "recs-title", aside: arrows("Рекомендуем", "recs") })}<div class="reel" data-slider="recs" tabindex="-1">${list.map((p) => card(ctx, p)).join("")}</div></div></section>`;

export const imageBlock = (ctx, b) =>
  `<section class="${cls("story", `story--${b.theme}`)}" data-ground="${b.theme === "dark" ? "black" : "paper"}" id="${b.id}" aria-labelledby="${b.id}-title"><div class="col"><div class="story__col"><div class="story__text"><h2 class="story__title" id="${b.id}-title" data-typeset="off">${esc(b.title)}</h2><a class="btn-arrow" href="${href(ctx, b.action[1])}"><span class="btn-arrow__label">${esc(b.action[0])}</span>${icon("arrow-right")}</a></div>${picture(b.image[0], b.image[1], { sizes: "(min-width: 48em) 55vw, 100vw", cls: "story__image" })}</div></div></section>`;

function wallBlock(ctx, b) {
  const w = b.wall;
  const one = (key) => {
    const c = w.cards[key];
    if (c.fact) { const [ey, n, unit, sh, lg] = c.fact; return `<div class="wall__card wall__fact"><p class="wall__ey">${esc(ey)}</p><div><p class="wall__num">${esc(n)}${unit ? `<small>${esc(unit)}</small>` : ""}</p><p class="wall__text"><span class="wall__short">${esc(sh)}</span><span class="wall__long">${esc(lg)}</span></p></div></div>`; }
    return `<figure class="wall__card wall__photo">${picture(c.photo[0], c.photo[1], { sizes: "(min-width: 64em) 25vw, 50vw", cls: "wall__pic" })}<figcaption class="wall__cap">${c.name ? `<b>${esc(c.name)}</b><span>${esc(c.role)}</span>` : `<span>${esc(c.text)}</span>`}</figcaption></figure>`;
  };
  const belts = (set) => w.columns[set].map((col, i) => `<div class="wall__belt" data-set="${set}" data-col="${i + 1}" data-wall-belt><div class="wall__strip">${col.map(one).join("")}</div></div>`).join("");
  return `<section class="story story--wall" data-ground="paper" id="${b.id}" aria-labelledby="${b.id}-title"><div class="col"><div class="wall" data-wall><div class="wall__head"><h2 class="story__title" id="${b.id}-title" data-typeset="off">${esc(b.title)}</h2><a class="btn-arrow" href="${href(ctx, b.action[1])}"><span class="btn-arrow__label">${esc(b.action[0])}</span>${icon("arrow-right")}</a></div><span class="wall__size" aria-hidden="true"></span>${belts("wide")}${belts("narrow")}</div></div></section>`;
}

function business(ctx) {
  const b = ctx.site.business;
  return `<section class="section business" data-ground="ink" id="business" aria-labelledby="business-title"><div class="col">${head({ title: b.title, id: "business-title", center: true, lead: b.lead })}<div class="business__cards">${b.cards.map((c) => `<article class="bcard">${picture(c.image[0], c.image[1], { sizes: "(min-width: 48em) 50vw, 100vw", cls: "bcard__image" })}<div class="bcard__info"><div class="bcard__head"><h3 class="bcard__title"><a href="${href(ctx, c.href)}">${esc(c.title)}</a></h3><span class="bcard__go" aria-hidden="true">${icon("arrow-right")}</span></div><p class="bcard__text">${esc(c.text)}</p></div></article>`).join("")}</div></div></section>`;
}

function facts(ctx) {
  const { facts: list, roast } = ctx.site, cfg = roastCfg(ctx.site), n = list.length;
  const say = (t) => (t === "{roast}" ? `<p data-roast="${cfg}"><span data-roast-in>Ближайшая обжарка — по будням в ${roast.hour}:00.</span></p>` : `<p>${esc(t.replace("{hour}", roast.hour))}</p>`);
  const panels = list.map((f, i) => `<article class="fmodal__panel" id="fact-${i}" data-fact-panel="${i}" aria-labelledby="fact-${i}-title" data-off inert><div class="fmodal__body"><span class="fmodal__icon" data-morph="icon">${icon(f.icon)}</span><h2 class="fmodal__title" id="fact-${i}-title" data-morph="title">${esc(f.title)}</h2><div class="fmodal__text">${f.more.map(say).join("")}</div></div></article>`).join("");
  const items = list.map((f, i) => `<li class="fact"><button class="fact__open" type="button" aria-haspopup="dialog" aria-controls="facts-modal" data-fact="${i}"><span class="fact__icon" data-morph="icon">${icon(f.icon)}</span><span class="fact__title" data-morph="title">${esc(f.title)}</span><span class="fact__more" aria-hidden="true" data-morph="plus">${icon("plus")}</span></button></li>`).join("");
  return `<section class="facts" data-ground="paper" aria-label="Как мы работаем"><div class="col"><ul class="facts__list">${items}</ul></div><dialog class="fmodal" id="facts-modal" data-facts-modal data-ground="paper" aria-labelledby="fact-0-title"><div class="fmodal__dim"></div><div class="fmodal__box" tabindex="-1" autofocus><div class="fmodal__ground"></div><button class="fmodal__close" type="button" aria-label="Закрыть" data-fact-close><span data-morph="plus">${icon("plus")}</span></button>${panels}<nav class="fmodal__nav" aria-label="Другие блоки" data-shorts="${esc(JSON.stringify(list.map((f) => f.short)))}"><button class="fmodal__step" type="button" data-fact-go="${n - 1}">${icon("chevron-left")}<span data-step-label>${esc(list[n - 1].short)}</span></button><button class="fmodal__step" type="button" data-fact-go="${1 % n}"><span data-step-label>${esc(list[1 % n].short)}</span>${icon("chevron-right")}</button></nav></div></dialog></section>`;
}
