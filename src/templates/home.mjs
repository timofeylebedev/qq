// Home page: hero with countdown, special offers, new arrivals, quiz banner, recommendations, business, approach/wall, facts.
import { arrows, head, page } from "./layout.mjs";
import { card, cardText, photoOf, pills, tasteChart } from "./components.mjs";
import { cls, esc, heroVideo, href, icon, picture, productMap, roastCfg, roastParagraph } from "./util.mjs";
import { digitsSVG } from "../../build/digits.mjs";

export function heroAbove(ctx, here) {
  const [label, to] = [
    ["Покупателям", ""],
    ["Бизнесу", "business/"]
  ].find(([, path]) => path !== here);
  return `<div class="hero__above"><a class="aud-go" href="${href(ctx, to)}"><span>${esc(label)}</span>${icon("arrow-out")}</a></div>`;
}

export function render(ctx) {
  const { site, products } = ctx;
  const bySlug = productMap(products);
  const fresh = [...products]
    .sort((a, b) => Number(b.tags.includes("Новинка")) - Number(a.tags.includes("Новинка")) || String(b.created).localeCompare(String(a.created)))
    .slice(0, site.featured.count);
  const recommended = site.recommended.slugs.map((slug) => bySlug.get(slug)).filter(Boolean);

  const body = [
    heroSection(ctx),
    promoSection(ctx),
    featuredSection(ctx, fresh),
    pickBanner(ctx),
    recsSection(ctx, recommended),
    businessSection(ctx),
    ...site.approach.map((block) => (block.wall ? wallBlock(ctx, block) : imageBlock(ctx, block))),
    factsSection(ctx)
  ].join("\n");

  return page(ctx, {
    title: "QQ Coffee — кофе свежей обжарки",
    description: "QQ Coffee — обжарщик спешелти-кофе: свежая обжарка каждый будний день, доставка по Москве и России.",
    ground: "black",
    main: "home",
    expect: "#business",
    body
  });
}

function heroSection(ctx) {
  const { hero, roast } = ctx.site;
  const linksHtml = hero.links
    .map(([label, to, ic]) => `<li data-hero-part><a class="hero__link"${to ? ` href="${href(ctx, to)}"` : ""}><span>${esc(label)}</span>${icon(ic)}</a></li>`)
    .join("");

  return `<section class="hero hero--above" data-hero data-ground="black" aria-labelledby="hero-title">
  ${heroVideo("hero__bg")}
  <div class="hero__info"><div class="col"><div class="hero__grid">
    <h1 class="hero__title" id="hero-title" data-hero-title>${esc(hero.title)}</h1>
    <div class="hero__dock">
      ${heroAbove(ctx, "")}
      <div class="hero__roast" data-roast="${roastCfg(ctx.site)}">
        <p class="hero__now" data-hero-part><span data-roast-day>&nbsp;</span><span class="hero__clock" data-roast-clock>&nbsp;</span><button class="hero__info-btn" type="button" aria-expanded="false" aria-controls="roast-note" aria-label="Как мы обжариваем" data-toggle>${icon("info")}</button></p>
        <p class="hero__count" data-hero-part><span class="sr"><span data-roast-say>Следующая обжарка через </span><span data-roast-count>00:00:00</span></span>${digitsSVG("00:00:00", { lit: false })}<span class="hero__date" data-roast-date hidden></span></p>
        <p class="hero__caption" aria-hidden="true" data-hero-part>До ближайшей обжарки</p>
        <p class="hero__note" id="roast-note" data-reveal><span>Обжариваем по будням в ${esc(roast.hour)}:00 по Москве. Заказ, оформленный до обжарки, уходит в неё.</span></p>
      </div>
      <ul class="hero__links">${linksHtml}</ul>
    </div>
  </div></div></div>
</section>`;
}

const formatMoney = (text) => esc(text).replace(/(\d)[ \u00a0]₽/g, '$1<span class="deal__half">\u00a0</span>₽');

function promoSection(ctx) {
  const promo = ctx.site.promo;
  if (!promo?.show || !promo.offers?.length) return "";
  const multiple = promo.offers.length > 1;

  const slides = promo.offers
    .map((offer, idx) => {
      const pic = picture(offer.pic, "", {
        sizes: offer.render ? "(min-width: 64em) 50vw, 100vw" : "(min-width: 95em) 1520px, 100vw",
        cls: "deal__pic",
        decorative: true
      });
      const codeBtn = offer.code
        ? `<button class="deal__code" type="button" data-copy="${esc(offer.code)}" aria-label="Скопировать промокод ${esc(offer.code)}"><span class="deal__label">Промокод</span><span class="deal__value">${esc(offer.code)}</span>${icon("copy")}</button>`
        : "";
      const actionLink = `<a class="btn-arrow btn-arrow--light" href="${href(ctx, offer.action[1])}"><span class="btn-arrow__label">${esc(offer.action[0])}</span>${icon("arrow-right")}</a>`;
      return (
        `<article class="deal${offer.render ? " deal--render" : ""}" data-tone="${offer.render ? "ink" : "black"}" data-offer aria-roledescription="слайд" aria-label="${idx + 1} из ${promo.offers.length}"${idx ? " data-off inert" : ""}>` +
        `${pic}` +
        `<div class="deal__words"><p class="deal__eyebrow">${esc(offer.eyebrow)}</p>` +
        `<h3 class="deal__title">${formatMoney(offer.title)}</h3>` +
        `<p class="deal__until">${esc(offer.until)}</p>` +
        `<div class="deal__actions">${codeBtn}${actionLink}</div></div></article>`
      );
    })
    .join("");

  const topBar = multiple
    ? `<div class="deals__top"><div class="deals__segs" role="group" aria-label="Предложения">${promo.offers
        .map(
          (offer, idx) =>
            `<button class="deals__seg" type="button" data-offer-go="${idx}" aria-label="${idx + 1}: ${esc(offer.short)}"${idx ? "" : ' aria-current="true"'}><span></span></button>`
        )
        .join("")}</div><button class="deals__hold" type="button" data-offers-hold aria-pressed="false" aria-label="Остановить смену предложений">${icon("pause", 'class="deals__on"')}${icon("play", 'class="deals__off"')}</button></div>`
    : "";

  const sideArrows = multiple
    ? `<div class="deals__side" data-tone="black"><div class="arrows" role="group" aria-label="Предложения"><button class="arrows__btn" type="button" data-offer-step="-1" aria-label="Назад">${icon("arrow-left")}</button><button class="arrows__btn" type="button" data-offer-step="1" aria-label="Вперёд">${icon("arrow-right")}</button></div></div>`
    : "";

  return `<section class="section section--first promo" data-ground="paper"${multiple ? ' aria-roledescription="карусель"' : ""} aria-labelledby="promo-title"><div class="col"><h2 class="sr" id="promo-title">Специальные предложения</h2><div class="deals"${multiple ? " data-offers" : ""}>${topBar}${slides}${sideArrows}</div></div></section>`;
}

function featuredSection(ctx, list) {
  const pager = `<div class="pager" role="group" aria-label="Новинки по одной">${list
    .map(
      (item, idx) =>
        `<button class="pager__dot" type="button" data-go="${idx}" aria-label="${idx + 1}: ${esc(item.name)}"${idx === 0 ? ' aria-current="true"' : ""}>${idx + 1}</button>`
    )
    .join("")}</div>`;

  const sparePhotos = ctx.site.featured.photos || [];
  let spareIdx = 0;

  const slides = list
    .map((item, idx) => {
      const photo = photoOf(ctx, item) || (sparePhotos.length ? sparePhotos[spareIdx++ % sparePhotos.length] : null);
      const mediaImg = photo ? picture(photo[0], photo[1], { sizes: "(min-width: 64em) 50vw, 100vw", decorative: true }) : "";
      return (
        `<article class="featured__slide" data-slide aria-roledescription="слайд" aria-label="${idx + 1} из ${list.length}"${idx ? " data-off inert" : ""}>` +
        `<div class="featured__text"><div class="featured__intro">` +
        `<h3 class="featured__name"><a href="${href(ctx, `coffee/${item.slug}/`)}">${esc(item.name)}</a></h3>` +
        `<p class="featured__about">${esc(item.about[0] || cardText(item))}</p></div>` +
        `<div class="featured__facts">${tasteChart(item.taste)}${pills(item.descriptors)}</div></div>` +
        `<div class="featured__media">${mediaImg}<p class="featured__caption">${esc(item.short)}</p></div>` +
        `</article>`
      );
    })
    .join("");

  return `<section class="section section--after-tight featured" data-ground="paper" aria-labelledby="featured-title"><div class="col">${head({ title: ctx.site.featured.title, id: "featured-title", middle: pager, aside: arrows("Новинки", "featured") })}<div class="featured__track" data-curl="featured">${slides}</div></div></section>`;
}

const pickBanner = (ctx) =>
  `<section class="section section--after-tight pick" data-ground="paper" aria-labelledby="pick-title"><div class="col"><a class="pick__box" data-tone="ink" href="${href(ctx, "catalog/?quiz")}"><h2 class="pick__title" id="pick-title">${esc(ctx.site.pick.title)}</h2><span class="btn btn--light pick__go" aria-hidden="true">${esc(ctx.site.pick.action)}</span></a></div></section>`;

const recsSection = (ctx, list) =>
  `<section class="section section--after-tight" data-ground="paper" aria-labelledby="recs-title"><div class="col">${head({ title: ctx.site.recommended.title, id: "recs-title", aside: arrows("Рекомендуем", "recs") })}<div class="reel" data-slider="recs" tabindex="-1">${list.map((item) => card(ctx, item)).join("")}</div></div></section>`;

export function imageBlock(ctx, block) {
  return (
    `<section class="${cls("story", `story--${block.theme}`)}" data-ground="${block.theme === "dark" ? "black" : "paper"}" id="${esc(block.id)}" aria-labelledby="${esc(block.id)}-title">` +
    `<div class="col"><div class="story__col">` +
    `<div class="story__text"><h2 class="story__title" id="${esc(block.id)}-title" data-typeset="off">${esc(block.title)}</h2>` +
    `<a class="btn-arrow" href="${href(ctx, block.action[1])}"><span class="btn-arrow__label">${esc(block.action[0])}</span>${icon("arrow-right")}</a></div>` +
    `${picture(block.image[0], block.image[1], { sizes: "(min-width: 48em) 55vw, 100vw", cls: "story__image" })}` +
    `</div></div></section>`
  );
}

function wallBlock(ctx, block) {
  const wall = block.wall;
  const renderCard = (key) => {
    const item = wall.cards[key];
    if (item.fact) {
      const [eyebrow, num, unit, shortText, longText] = item.fact;
      return (
        `<div class="wall__card wall__fact"><p class="wall__ey">${esc(eyebrow)}</p>` +
        `<div><p class="wall__num">${esc(num)}${unit ? `<small>${esc(unit)}</small>` : ""}</p>` +
        `<p class="wall__text"><span class="wall__short">${esc(shortText)}</span><span class="wall__long">${esc(longText)}</span></p></div></div>`
      );
    }
    const caption = item.name
      ? `<b>${esc(item.name)}</b><span>${esc(item.role)}</span>`
      : `<span>${esc(item.text)}</span>`;
    return `<figure class="wall__card wall__photo">${picture(item.photo[0], item.photo[1], { sizes: "(min-width: 64em) 25vw, 50vw", cls: "wall__pic" })}<figcaption class="wall__cap">${caption}</figcaption></figure>`;
  };

  const renderBelts = (setName) =>
    wall.columns[setName]
      .map(
        (colKeys, idx) =>
          `<div class="wall__belt" data-set="${setName}" data-col="${idx + 1}" data-wall-belt><div class="wall__strip">${colKeys.map(renderCard).join("")}</div></div>`
      )
      .join("");

  return (
    `<section class="story story--wall" data-ground="paper" id="${esc(block.id)}" aria-labelledby="${esc(block.id)}-title">` +
    `<div class="col"><div class="wall" data-wall>` +
    `<div class="wall__head"><h2 class="story__title" id="${esc(block.id)}-title" data-typeset="off">${esc(block.title)}</h2>` +
    `<a class="btn-arrow" href="${href(ctx, block.action[1])}"><span class="btn-arrow__label">${esc(block.action[0])}</span>${icon("arrow-right")}</a></div>` +
    `<span class="wall__size" aria-hidden="true"></span>${renderBelts("wide")}${renderBelts("narrow")}` +
    `</div></div></section>`
  );
}

function businessSection(ctx) {
  const biz = ctx.site.business;
  const cardsHtml = biz.cards
    .map(
      (item) =>
        `<article class="bcard">${picture(item.image[0], item.image[1], { sizes: "(min-width: 48em) 50vw, 100vw", cls: "bcard__image" })}` +
        `<div class="bcard__info"><div class="bcard__head">` +
        `<h3 class="bcard__title"><a href="${href(ctx, item.href)}">${esc(item.title)}</a></h3>` +
        `<span class="bcard__go" aria-hidden="true">${icon("arrow-right")}</span></div>` +
        `<p class="bcard__text">${esc(item.text)}</p></div></article>`
    )
    .join("");
  return `<section class="section business" data-ground="ink" id="business" aria-labelledby="business-title"><div class="col">${head({ title: biz.title, id: "business-title", center: true, lead: biz.lead })}<div class="business__cards">${cardsHtml}</div></div></section>`;
}

function factsSection(ctx) {
  const { facts, roast } = ctx.site;
  const cfg = roastCfg(ctx.site);
  const count = facts.length;

  const panels = facts
    .map(
      (fact, idx) =>
        `<article class="fmodal__panel" id="fact-${idx}" data-fact-panel="${idx}" aria-labelledby="fact-${idx}-title" data-off inert>` +
        `<div class="fmodal__body"><span class="fmodal__icon" data-morph="icon">${icon(fact.icon)}</span>` +
        `<h2 class="fmodal__title" id="fact-${idx}-title" data-morph="title">${esc(fact.title)}</h2>` +
        `<div class="fmodal__text">${fact.more.map((line) => roastParagraph(line, cfg, roast.hour)).join("")}</div></div></article>`
    )
    .join("");

  const items = facts
    .map(
      (fact, idx) =>
        `<li class="fact"><button class="fact__open" type="button" aria-haspopup="dialog" aria-controls="facts-modal" data-fact="${idx}">` +
        `<span class="fact__icon" data-morph="icon">${icon(fact.icon)}</span>` +
        `<span class="fact__title" data-morph="title">${esc(fact.title)}</span>` +
        `<span class="fact__more" aria-hidden="true" data-morph="plus">${icon("plus")}</span></button></li>`
    )
    .join("");

  const shortsAttr = esc(JSON.stringify(facts.map((f) => f.short)));
  return (
    `<section class="facts" data-ground="paper" aria-label="Как мы работаем"><div class="col"><ul class="facts__list">${items}</ul></div>` +
    `<dialog class="fmodal" id="facts-modal" data-facts-modal data-ground="paper" aria-labelledby="fact-0-title">` +
    `<div class="fmodal__dim"></div><div class="fmodal__box" tabindex="-1" autofocus><div class="fmodal__ground"></div>` +
    `<button class="fmodal__close" type="button" aria-label="Закрыть" data-fact-close><span data-morph="plus">${icon("plus")}</span></button>` +
    `${panels}` +
    `<nav class="fmodal__nav" aria-label="Другие блоки" data-shorts="${shortsAttr}">` +
    `<button class="fmodal__step" type="button" data-fact-go="${count - 1}">${icon("chevron-left")}<span data-step-label>${esc(facts[count - 1].short)}</span></button>` +
    `<button class="fmodal__step" type="button" data-fact-go="${1 % count}"><span data-step-label>${esc(facts[1 % count].short)}</span>${icon("chevron-right")}</button>` +
    `</nav></div></dialog></section>`
  );
}
