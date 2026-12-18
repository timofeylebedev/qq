// Information pages: business, contacts, FAQ, delivery, privacy, about.
import { head, page } from "./layout.mjs";
import { heroAbove, imageBlock } from "./home.mjs";
import { check, contacts, dialog, field, linked, pageHead, tiles } from "./blocks.mjs";
import { availableSocial, cls, esc, heroVideo, href, icon, picture, read, roastCfg, roastParagraph, rub } from "./util.mjs";

const REQUEST_TITLES = {
  Заявка: "Заявка на сотрудничество",
  "Прайс-лист": "Заявка на прайс-лист",
  Консалтинг: "Запись на консалтинг",
  "Школа бариста": "Запись в школу бариста"
};

const requestButton = (topic, inner, className) =>
  `<button class="${className}" type="button" data-dialog="request" data-topic="${esc(topic)}" data-title="${esc(REQUEST_TITLES[topic] || REQUEST_TITLES["Заявка"])}">${inner}</button>`;

function quotesBlock(items) {
  const list = items
    .filter((item) => item.fragment)
    .map(
      (item) =>
        `<li class="quote"><p class="quote__head">${icon("quote")}<span class="quote__who">${esc(item.company)}</span></p><p class="quote__text">${esc(item.fragment)}</p></li>`
    )
    .join("");
  return (
    `<section class="hero__quotes" data-hero-part aria-label="Отзывы кофеен" tabindex="0">` +
    `<div class="quotes__window"><div class="quotes__clip"><div class="quotes">` +
    `<ul class="quotes__list">${list}</ul><ul class="quotes__list" aria-hidden="true">${list}</ul>` +
    `</div></div></div></section>`
  );
}

const contactsSection = (ctx, extra = "", level = 2) =>
  `<section class="${cls("section", extra)}" data-ground="paper" id="contacts" aria-labelledby="contacts-title"><div class="col">${head({ title: "Контакты", id: "contacts-title" })}${contacts(ctx, { level })}</div></section>`;

export function business(ctx) {
  const data = read("data/business.json");
  const actionLabel = (action) => `<span>${esc(action.text)}</span>${icon(action.icon)}`;

  const actionItems = data.actions
    .map((action) => {
      const control = action.dialog
        ? requestButton(action.topic, actionLabel(action), "hero__link")
        : `<a class="hero__link" href="${action.href.startsWith("#") ? esc(action.href) : href(ctx, action.href)}">${actionLabel(action)}</a>`;
      return `<li data-hero-part>${control}</li>`;
    })
    .join("");

  const hero = `<section class="hero hero--above hero--biz"${data.titleFill ? ` style="--fill: ${Number(data.titleFill)}"` : ""} data-hero data-ground="black" aria-labelledby="bhero-title">
  ${picture(data.image[0], data.image[1], { sizes: "100vw", cls: "hero__bg hero__photo", eager: true })}
  <div class="hero__info"><div class="col"><div class="hero__grid">
    <h1 class="${cls("hero__title", data.titleTight && "hero__title--tight")}" id="bhero-title" data-hero-title>${esc(data.title)}</h1>
    <div class="hero__dock">${heroAbove(ctx, "business/")}${quotesBlock(data.reviews.items)}<ul class="hero__links">${actionItems}</ul></div>
  </div></div></div>
</section>`;

  const reasons = `<section class="section" data-ground="paper" aria-labelledby="reasons-title"><div class="col">${head({ title: data.reasons.title, id: "reasons-title", typeset: "off" })}${tiles(data.reasons.items, { cols: "4", cls: "tiles--icons" })}</div></section>`;

  const offerItems = data.start.items
    .map(
      (offer) =>
        `<li class="offer" data-tone="black">` +
        `${picture(offer.image[0], offer.image[1], { sizes: "(min-width: 48em) 50vw, 100vw", cls: "offer__image" })}` +
        `<div class="offer__info"><h3 class="offer__title">${esc(offer.title)}</h3><p class="offer__text">${esc(offer.text)}</p>` +
        `${requestButton(offer.topic, `<span class="btn-arrow__label">Записаться</span>${icon("arrow-right")}`, "btn-arrow")}</div></li>`
    )
    .join("");

  const priceRow = requestButton(
    data.start.price.topic,
    `<span class="rowlink__icon">${icon("table")}</span><span class="rowlink__title">${esc(data.start.price.title)}</span><span class="rowlink__go">${icon("arrow-right")}</span>`,
    "rowlink"
  );
  const start = `<section class="section section--after-tight" data-ground="paper" aria-labelledby="start-title"><div class="col">${head({ title: data.start.title, id: "start-title" })}<ul class="offers">${offerItems}</ul>${priceRow}</div></section>`;

  const reviewItems = data.reviews.items
    .map(
      (rev) =>
        `<li class="review">${picture(rev.image[0], rev.image[1], { sizes: "(min-width: 64em) 33vw, (min-width: 48em) 50vw, 100vw", cls: "review__image" })}` +
        `<figure class="review__body" data-tone="ink"><blockquote class="review__text"><p>${esc(rev.text)}</p></blockquote><figcaption class="review__who">${esc(rev.who)}</figcaption></figure></li>`
    )
    .join("");
  const reviews = `<section class="section section--after-tight" data-ground="paper" aria-labelledby="reviews-title"><div class="col">${head({ title: data.reviews.title, id: "reviews-title" })}<ul class="reviews">${reviewItems}</ul></div></section>`;

  const req = data.request;
  const reqForm = dialog({
    id: "request",
    title: req.title,
    body:
      `<form class="form form--dialog" data-tone="cloud" data-request action="#">` +
      `<input type="hidden" name="topic" value="Прайс-лист" data-topic-field>` +
      `${req.fields.map((f) => field({ ...f, id: `req-${f.name}`, required: f.name === "name" || f.name === "phone" })).join("")}` +
      `<div class="fcell">${check("news", req.news)}</div>` +
      `<button class="btn form__submit" type="submit">${esc(req.submit)}</button></form>`
  });

  return page(ctx, {
    title: "QQ Coffee для кофеен",
    description: data.lead,
    ground: "black",
    main: "business-page",
    body: [hero, reasons, start, reviews, contactsSection(ctx, "section--after-tight"), reqForm].join("\n")
  });
}

function socialBlock(ctx) {
  const list = availableSocial(ctx.site);
  if (!list.length) return "";
  const cellInner = (name, ic) => `<span class="social__icon">${icon(ic)}</span><span class="social__name">${esc(name)}</span>`;
  const items = list
    .map(([name, ic, to]) => {
      const el = to
        ? `<a class="social__cell" data-net="${esc(ic)}" href="${esc(to)}" target="_blank" rel="noopener">${cellInner(name, ic)}</a>`
        : `<span class="social__cell" data-net="${esc(ic)}">${cellInner(name, ic)}</span>`;
      return `<li>${el}</li>`;
    })
    .join("");
  return `<h2 class="legal__title" id="social-title">Мы в соцсетях</h2><ul class="social" aria-labelledby="social-title">${items}</ul>`;
}

export const contactsPage = (ctx) =>
  page(ctx, {
    title: "Контакты — QQ Coffee",
    description: "Офис и производство QQ Coffee: адреса, телефоны, почта и реквизиты.",
    main: "contacts-page",
    body: `<section class="section section--first" data-ground="paper" aria-labelledby="contacts-title"><div class="col">${pageHead({ title: "Контакты", id: "contacts-title" })}${contacts(ctx, { level: 1, before: socialBlock(ctx) })}</div></section>`
  });

export function faq(ctx) {
  const data = read("data/faq.json");
  const groupsHtml = data.groups
    .map((group, gi) => {
      const itemsHtml = group.items
        .map(
          (item) =>
            `<details class="qa"${item.placeholder ? " data-placeholder" : ""}><summary class="qa__q">${esc(item.q)}</summary>` +
            `<div class="qa__a">${item.a.map((para) => `<p>${linked(ctx, para)}</p>`).join("")}</div></details>`
        )
        .join("");
      return `<section class="qa-group" aria-labelledby="qa-${gi}"><h2 class="qa-group__title" id="qa-${gi}">${esc(group.title)}</h2><div class="qa-list" data-tone="cloud">${itemsHtml}</div></section>`;
    })
    .join("");

  return page(ctx, {
    title: "Вопросы и ответы — QQ Coffee",
    description: "Как выбрать и хранить кофе, как оплатить и когда придёт заказ, кофе для бизнеса.",
    main: "faq-page",
    body: `<section class="section section--first" data-ground="paper" aria-labelledby="faq-title"><div class="col"><div class="narrow">${pageHead({ title: data.title, id: "faq-title" })}${groupsHtml}</div></div></section>`
  });
}

export function delivery(ctx) {
  const { site } = ctx;
  const cfg = roastCfg(site);
  const items = site.facts.map((fact) => ({
    icon: fact.icon,
    title: fact.title,
    level: 2,
    html: fact.more
      .map((line, idx) =>
        roastParagraph(line, cfg, site.roast.hour, {
          cls: line === "{roast}" ? "tile__note" : "tile__text",
          suffix: fact.free && idx === fact.more.length - 1 ? ` От ${rub(site.shop.free)}.` : ""
        })
      )
      .join("")
  }));

  return page(ctx, {
    title: "Доставка и оплата — QQ Coffee",
    description: "Обжариваем каждый будний день, принимаем оплату на сайте и при получении, доставляем СДЭК по Москве и России.",
    main: "delivery-page",
    body: `<section class="section section--first" data-ground="paper" aria-labelledby="delivery-title"><div class="col">${pageHead({ title: "Доставка и оплата", id: "delivery-title" })}${tiles(items, { cols: "3", cls: "tiles--icons tiles--facts" })}<p class="golink-row"><a class="golink" href="${href(ctx, "catalog/")}">Перейти в каталог${icon("arrow-right")}</a></p></div></section>`
  });
}

export function privacy(ctx) {
  const data = read("data/privacy.json");
  const summary = data.summary;
  const renderBlock = (block) =>
    typeof block === "string"
      ? `<p>${esc(block)}</p>`
      : `<ul>${block.list.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>`;

  const summaryItems = summary.items
    .map(
      (item) =>
        `<div class="note__item"><h3>${esc(item.title)}</h3>` +
        `${item.text ? `<p>${esc(item.text)}</p>` : ""}` +
        `${item.list ? `<ol>${item.list.map((line) => `<li>${esc(line)}</li>`).join("")}</ol>` : ""}</div>`
    )
    .join("");

  const sectionsHtml = data.sections
    .map((sec) => `<h2>${esc(sec.title)}</h2>${sec.blocks.map(renderBlock).join("")}`)
    .join("");

  const body = `<section class="section section--first" data-ground="paper" aria-labelledby="privacy-title"><div class="col"><div class="narrow">
    ${pageHead({ title: data.title, id: "privacy-title", sub: `<p class="phead__sub">${esc(data.edition)}</p>` })}
    <aside class="note" data-tone="cloud" aria-labelledby="summary-title"><h2 class="note__title" id="summary-title">${esc(summary.title)}</h2>${summaryItems}${summary.note ? `<p class="note__foot">${esc(summary.note)}</p>` : ""}</aside>
    <div class="prose">${sectionsHtml}</div>
  </div></div></section>`;

  return page(ctx, {
    title: "Политика конфиденциальности — QQ Coffee",
    description: "Как QQ Coffee обрабатывает персональные данные посетителей сайта.",
    main: "privacy-page",
    body
  });
}

export function about(ctx) {
  const data = read("data/about.json");
  const hero =
    `<section class="ahero" data-ground="black" aria-labelledby="about-title">${heroVideo("ahero__bg")}<div class="col"><h1 class="ahero__title" id="about-title">${esc(data.title)}</h1></div></section>` +
    `<section class="letter-wrap" data-ground="paper" aria-label="Письмо основателя"><div class="col"><article class="letter" data-tone="cloud">${data.letter.map((p) => `<p>${esc(p)}</p>`).join("")}<p class="letter__sign">${picture(data.signature.image, data.signature.name, { sizes: "12rem", cls: "letter__signature" })}</p></article></div></section>`;

  const teamItems = data.team.people
    .map(
      (person) =>
        `<li class="person">${picture(person.image, `${person.name}, ${person.role.toLowerCase()}`, { sizes: "(min-width: 64em) 25vw, (min-width: 22rem) 50vw, 100vw", cls: "person__photo" })}<h3 class="person__name">${esc(person.name)}</h3><p class="person__role">${esc(person.role)}</p></li>`
    )
    .join("");
  const team = `<section class="section" data-ground="paper" aria-labelledby="team-title"><div class="col">${head({ title: data.team.title, id: "team-title" })}<ul class="team">${teamItems}</ul></div></section>`;

  const approach = imageBlock(ctx, ctx.site.approach.find((b) => b.id === "approach"));

  const instaItems = data.instagram.posts
    .map(
      ([img, alt]) =>
        `<li class="strip__item">${picture(img, alt, { sizes: "(min-width: 64em) 20vw, 60vw", cls: "strip__photo" })}</li>`
    )
    .join("");
  const insta = `<section class="section" data-ground="paper" aria-labelledby="insta-title"><div class="col">${head({ title: data.instagram.title, id: "insta-title" })}<ul class="strip" data-slider="insta" tabindex="0">${instaItems}</ul></div></section>`;

  return page(ctx, {
    title: "О компании — QQ Coffee",
    description: data.letter[0],
    ground: "black",
    main: "about-page",
    body: [hero, team, approach, insta, contactsSection(ctx)].join("\n")
  });
}
