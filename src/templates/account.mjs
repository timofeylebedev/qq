// Account pages: profile (activity, taste map, feedback prompt, next coffee), orders, order detail, purchases, beans dialog, settings.
import { page } from "./layout.mjs";
import { card, hasPackshot, packSrc, photoOf } from "./components.mjs";
import { badge, check, coffeeMedia, dialog, field, meta, pageHead, panel, paneltabs, rows, subtabs } from "./blocks.mjs";
import { cls, esc, href, icon, picture, plural, productMap, read, rub } from "./util.mjs";
import { account, dateShort, dateTime, monthOf } from "./account-data.mjs";
import { formStart, promptOf, purchaseOf, replyHtml, replyOf, rowOf } from "../scripts/feedback.js";

const ACCOUNT_TABS = [
  ["Профиль", "account/"],
  ["Активность", null],
  ["Заказы", "account/orders/"],
  ["Покупки", "account/purchases/"],
  ["Настройки", "account/settings/"]
];

const COUNTRY_SHAPES = read("design/countries.json");
const fbAccountAttr = (acc) =>
  ` data-fb-account="${esc(JSON.stringify({ ...acc.fb.lite, answers: acc.fb.answers }))}"`;

function accountPage(ctx, { title, here, body, description, extra = null, feedback = true }) {
  const acc = account(ctx.products);
  const statsHtml = `<dl class="stats">${acc.stats.map(([val, label]) => `<div><dt>${esc(label)}</dt><dd>${esc(val)}</dd></div>`).join("")}</dl>`;
  return page(ctx, {
    title: `${title} — QQ Coffee`,
    description,
    main: "account-page",
    body:
      `<section class="section section--first account" data-ground="paper" aria-labelledby="account-title"${feedback ? fbAccountAttr(acc) : ""}>` +
      `<div class="col">${pageHead({ title: `${acc.person.first} ${acc.person.last}`, id: "account-title", aside: statsHtml })}` +
      `${subtabs(ctx, ACCOUNT_TABS, { label: "Личный кабинет", here })}${body(acc)}</div></section>` +
      `${extra ? "\n" + extra(acc) : ""}`
  });
}

function orderFeedbackLine(ctx, acc, order) {
  const liteOrder = acc.fb.lite.orders.find((o) => o.id === order.id);
  const row = rowOf(acc.fb.S, liteOrder, acc.fb.today, acc.fb.F);
  const inner =
    row.kind === "ask"
      ? `<a class="orow__fblink" href="${href(ctx, `account/orders/${order.id}/`)}#feedback">${esc(row.text)}</a>`
      : esc(row.text);
  return `<p class="${cls("orow__fb", `orow__fb--${row.kind}`)}" data-fb-row="${esc(order.id)}">${inner}</p>`;
}

function orderRow(ctx, order, { level = 3, acc = null } = {}) {
  return (
    `<article class="orow" data-tone="cloud">` +
    `<div class="orow__media">${coffeeMedia(ctx, order.items[0].p, { sizes: "12rem" })}${badge(order.count, `${order.count} шт.`)}</div>` +
    `<div class="orow__body"><div class="orow__head">` +
    `<h${level} class="orow__title"><a class="orow__link" href="${href(ctx, `account/orders/${order.id}/`)}">${esc(order.names.join(", "))}</a></h${level}>` +
    `<p class="orow__sum">${rub(order.total)}</p></div>` +
    `<p class="orow__line">${esc(order.delivery.type)}: ${esc(order.delivery.address)}</p>` +
    `${meta([`№ ${order.id}`, dateTime(order.date)])}` +
    `<p class="${cls("status", `status--${order.statusKind}`)}">${esc(order.statusText)}</p>` +
    `${acc ? orderFeedbackLine(ctx, acc, order) : ""}</div></article>`
  );
}

function purchaseFeedbackLine(ctx, acc, slug) {
  const status = purchaseOf(acc.fb.S, acc.fb.lite, slug, acc.fb.today, acc.fb.F);
  const inner =
    status.kind === "later"
      ? esc(status.text)
      : `<a class="link" href="${href(ctx, `account/orders/${status.order}/`)}#fb-${esc(status.order)}-${esc(slug)}">${esc(status.text)}</a>`;
  return `<p class="${cls("pcard__fb", `pcard__fb--${status.kind}`)}" data-fb-card="${esc(slug)}">${inner}</p>`;
}

function purchaseCard(ctx, item, acc = null) {
  const onPhoto = photoOf(ctx, item.p) ? " data-on-photo" : "";
  const countBadge = item.count > 1 ? badge(item.count, `Куплено ${item.count} раза`) : "<span></span>";
  return (
    `<article class="pcard" data-card data-slug="${esc(item.slug)}">` +
    `<div class="pcard__media">${coffeeMedia(ctx, item.p, { sizes: "(min-width: 64em) 25vw, 50vw" })}` +
    `<div class="pcard__top"${onPhoto}>${countBadge}<span class="pcard__price">${rub(item.price)}</span></div></div>` +
    `<h3 class="pcard__name"><a class="card__link" href="${href(ctx, `coffee/${item.slug}/`)}">${esc(item.p.name)}</a></h3>` +
    `${meta([item.weight, item.grind, item.roastText])}` +
    `${acc ? purchaseFeedbackLine(ctx, acc, item.slug) : ""}</article>`
  );
}

function progressRing(share, size = 200, strokeWidth = 24) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, share));
  const half = size / 2;
  return (
    `<svg class="ring" viewBox="0 0 ${size} ${size}" aria-hidden="true" focusable="false">` +
    `<circle class="ring__track" cx="${half}" cy="${half}" r="${radius}" stroke-width="${strokeWidth}"/>` +
    `<circle class="ring__fill" cx="${half}" cy="${half}" r="${radius}" stroke-width="${strokeWidth}" stroke-dasharray="${(circumference * clamped).toFixed(1)} ${circumference.toFixed(1)}" transform="rotate(-90 ${half} ${half})"/></svg>`
  );
}

function beansDial(acc, { big = false } = {}) {
  const b = acc.beans;
  return (
    `<div class="${cls("dial", big && "dial--big")}">` +
    `${progressRing(b.next ? b.next.share : 1, big ? 240 : 200)}` +
    `<div class="dial__in"><p class="dial__n">${icon("bean")}<span>${b.balance}</span></p>` +
    `<p class="dial__level">${esc(b.level)}</p>` +
    `${big && b.next ? `<p class="dial__next">${b.next.left} до ${esc(b.next.name)}</p>` : ""}</div></div>`
  );
}

function countriesGrid(acc, products) {
  const counts = new Map(acc.countries);
  const ordered = [...new Set(products.flatMap((p) => p.countries))].sort(
    (a, b) => (counts.get(b) || 0) - (counts.get(a) || 0)
  );
  const items = ordered
    .map((country) => {
      const shape = COUNTRY_SHAPES[country];
      const count = counts.get(country) || 0;
      const svg = shape
        ? `<svg class="land__shape" viewBox="0 0 ${shape.w} ${shape.h}" aria-hidden="true" focusable="false"><path d="${shape.d}"/></svg>`
        : "";
      return (
        `<li class="${cls("land", count && "land--got")}">${svg}` +
        `<span class="${shape ? "sr" : "land__name"}">${esc(country)}${count ? `: ${count}` : ", ещё не пробовали"}</span>` +
        `${count ? `<span class="badge land__n" aria-hidden="true">${count}</span>` : ""}</li>`
      );
    })
    .join("");
  return `<ul class="lands">${items}</ul>`;
}

const descriptorsWaffle = ({ descriptors: { all, tried } }) =>
  `<div class="waffle" role="img" aria-label="Попробовано ${tried} дескрипторов из ${all}">${Array.from({ length: all }, (_, idx) => `<span${idx < tried ? ' class="on"' : ""}></span>`).join("")}</div><p class="waffle__say">${tried} из ${all}</p>`;

function beansDialog(ctx, acc, open) {
  const b = acc.beans;
  const maxMonthly = Math.max(5, ...b.monthly.map(([, v]) => v));
  const top = Math.ceil(maxMonthly / 5) * 5;
  const barsLabel = b.monthly.map(([m, v]) => `${m} ${v}`).join(", ");
  const barsHtml =
    `<figure class="bars" aria-label="${esc(`Начисления по месяцам: ${barsLabel}`)}">` +
    `<ol class="bars__scale" aria-hidden="true">${[4, 3, 2, 1, 0].map((i) => `<li>${(top / 4) * i}</li>`).join("")}</ol>` +
    `<ol class="bars__cols" aria-hidden="true">${b.monthly.map(([m, v]) => `<li style="--v: ${(v / top).toFixed(3)}"><span class="bars__bar"></span><span class="bars__label">${esc(m)}</span></li>`).join("")}</ol></figure>`;

  const renderHistory = (list, sign) => {
    if (!list.length) return `<p class="dialog__empty">Пока ничего.</p>`;
    const months = [...new Set(list.map((x) => monthOf(x.o.date)))];
    return months
      .map((month) => {
        const rowsHtml = list
          .filter((x) => monthOf(x.o.date) === month)
          .map(
            ({ o, amount }) =>
              `<li class="hrow" data-tone="cloud"><p class="hrow__head"><a class="hrow__title" href="${href(ctx, `account/orders/${o.id}/`)}">${esc(o.names.join(", "))}</a><span class="hrow__n">${sign}${Math.abs(amount)}</span></p>${meta([`№ ${o.id}`, rub(o.total)])}</li>`
          )
          .join("");
        return `<h3 class="history__month">${esc(month)}</h3><ul class="history">${rowsHtml}</ul>`;
      })
      .join("");
  };

  const body =
    `<div class="dialog__body">` +
    `<div class="beans" data-tone="cloud">${beansDial(acc, { big: true })}<p class="beans__foot"><span>${esc(b.rate)}</span>${b.next ? `<span>${b.next.left} до ${esc(b.next.name)}</span>` : ""}</p></div>` +
    `<div class="refer" data-tone="cloud"><p class="refer__text"><b>${esc(b.referral.text)}</b><br>${esc(b.referral.hint)}</p><button class="btn refer__copy" type="button" data-copy="https://${esc(b.referral.link)}">${icon("copy")}<span>${esc(b.referral.link)}</span></button></div>` +
    `<div class="beans__tabs">${paneltabs([["Начисления", "in"], ["Списания", "out"], ["Условия", "rules"]], { label: "Зернышки", name: "beans" })}</div>` +
    `<div class="beans__panel" id="beans-in" role="tabpanel" aria-labelledby="beans-tab-in">${barsHtml}${renderHistory(b.earned, "+")}</div>` +
    `<div class="beans__panel" id="beans-out" role="tabpanel" aria-labelledby="beans-tab-out" hidden>${renderHistory(b.spent, "−")}</div>` +
    `<div class="beans__panel" id="beans-rules" role="tabpanel" aria-labelledby="beans-tab-rules" hidden><ul class="rules">${b.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>` +
    `</div>`;

  return dialog({
    id: "beans",
    title: "Зернышки",
    body,
    wide: true,
    open,
    home: open ? href(ctx, "account/") : "",
    homeTitle: "Профиль — QQ Coffee"
  });
}

export const profile = (ctx, { beans = false } = {}) =>
  accountPage(ctx, {
    title: beans ? "Зернышки" : "Профиль",
    here: "account/",
    description: "Личный кабинет: активность, заказы, покупки.",
    body: (acc) => {
      const quizCards = ctx.products
        .filter((p) => acc.fb.F.coffees.some((c) => c.slug === p.slug && !c.decaf))
        .map(
          (p) =>
            `<div class="next__item" data-taste-item="${esc(p.slug)}" hidden><p class="next__tag" data-taste-tag></p>${card({ ...ctx, page: "quiztaste" }, p, { size: "third" })}</div>`
        )
        .join("");

      return (
        `${fbPromptSection(ctx, acc)}` +
        `<section class="part" aria-labelledby="activity-title"><h2 class="part__title" id="activity-title">Активность</h2>` +
        `<ul class="tiles tiles--cloud activity">` +
        `<li class="tile"><div class="tile__head"><h3 class="tile__title">Зернышки</h3><a class="tile__more" href="${href(ctx, "account/beans/")}" data-dialog="beans" aria-label="Подробнее о зернышках">${icon("plus-round")}</a></div>${beansDial(acc)}</li>` +
        `<li class="tile"><div class="tile__head"><h3 class="tile__title">Ваш вкус</h3></div>${tasteMapFigure(ctx, acc)}</li>` +
        `<li class="tile"><div class="tile__head"><h3 class="tile__title">Страны</h3></div>${countriesGrid(acc, ctx.products)}</li>` +
        `<li class="tile"><div class="tile__head"><h3 class="tile__title">Дескрипторы</h3></div>${descriptorsWaffle(acc)}</li>` +
        `</ul></section>` +
        `<section class="part" aria-labelledby="orders-title"><div class="part__head"><h2 class="part__title" id="orders-title">Заказы</h2><a class="iconlink" href="${href(ctx, "account/orders/")}"><span>Все заказы</span>${icon("arrow-right")}</a></div><div class="orows">${orderRow(ctx, acc.orders[0], { acc })}</div></section>` +
        `<section class="part" aria-labelledby="buys-title"><div class="part__head"><h2 class="part__title" id="buys-title">Покупки</h2><a class="iconlink" href="${href(ctx, "account/purchases/")}"><span>Все покупки</span>${icon("arrow-right")}</a></div><div class="grid grid--quarters">${acc.purchases.slice(0, 4).map((x) => purchaseCard(ctx, x, acc)).join("")}</div></section>` +
        `<section class="part" aria-labelledby="quiztaste-title" data-taste-part hidden><div class="part__head"><h2 class="part__title" id="quiztaste-title">Ваш подбор</h2><a class="iconlink" href="${href(ctx, "catalog/?quiz")}" data-taste-again><span>Открыть подбор</span>${icon("arrow-right")}</a></div><div class="next__grid taste-part" data-taste-list>${quizCards}</div></section>` +
        `${nextCoffeeSection(ctx, acc)}`
      );
    },
    extra: (acc) => beansDialog(ctx, acc, beans)
  });

export const orders = (ctx) =>
  accountPage(ctx, {
    title: "Заказы",
    here: "account/orders/",
    description: "Ваши заказы QQ Coffee.",
    body: (acc) => {
      const months = [...new Set(acc.orders.map((o) => monthOf(o.date)))];
      const sections = months
        .map((month, idx) => {
          const rowsHtml = acc.orders
            .filter((o) => monthOf(o.date) === month)
            .map((o) => orderRow(ctx, o, { level: 4, acc }))
            .join("");
          return `<section class="part part--month" aria-labelledby="m-${idx}"><h3 class="part__month" id="m-${idx}">${esc(month)}</h3><div class="orows">${rowsHtml}</div></section>`;
        })
        .join("");
      return `<h2 class="sr">Заказы</h2>${sections}`;
    }
  });

export const purchases = (ctx) =>
  accountPage(ctx, {
    title: "Покупки",
    here: "account/purchases/",
    description: "Кофе, который вы покупали, и что вы о нём сказали.",
    body: (acc) =>
      `<h2 class="sr">Покупки</h2><div class="grid grid--quarters part">${acc.purchases.map((x) => purchaseCard(ctx, x, acc)).join("")}</div>`
  });

export const settings = (ctx) =>
  accountPage(ctx, {
    title: "Настройки",
    here: "account/settings/",
    description: "Ваши данные, адреса доставки и письма.",
    feedback: false,
    body: (acc) => `<div class="narrow narrow--form settings" data-settings>
    <section class="settings__group" aria-labelledby="set-data"><h2 class="settings__title" id="set-data">Ваши данные</h2><div class="form" data-tone="cloud">${field({ name: "first", label: "Имя", value: acc.person.first, autocomplete: "given-name", id: "set-first" })}${field({ name: "last", label: "Фамилия", value: acc.person.last, autocomplete: "family-name", id: "set-last" })}${field({ name: "phone", label: "Телефон", value: acc.person.phone, type: "tel", autocomplete: "tel", id: "set-phone" })}${field({ name: "email", label: "Email", value: acc.person.email, type: "email", autocomplete: "email", id: "set-email" })}</div></section>
    <section class="settings__group" aria-labelledby="set-addr"><h2 class="settings__title" id="set-addr">Адреса доставки</h2><ul class="form" data-tone="cloud">${acc.addresses.map((a) => `<li class="fcell"><p class="fcell__label">${esc(a.type)}</p><p class="fcell__value">${esc(a.address)}</p></li>`).join("")}<li class="fcell fcell--action"><button class="iconlink" type="button" data-soon="Новый адрес можно будет добавить, когда заработает личный кабинет">${icon("plus")}<span>Добавить</span></button></li></ul></section>
    <section class="settings__group" aria-labelledby="set-mail"><h2 class="settings__title" id="set-mail">Получение писем</h2><fieldset class="form" data-tone="cloud"><legend class="sr">Какие письма присылать</legend><div class="fcell fcell--checks">${acc.letters.map(([val, label, on]) => check("letters", label, { value: val, checked: on })).join("")}</div></fieldset></section>
    <p class="settings__out"><button class="link" type="button" data-soon="Выход заработает вместе с личным кабинетом">Выйти</button></p>
  </div>`
  });

export function order(ctx, id) {
  const acc = account(ctx.products);
  const ord = acc.orders.find((o) => o.id === id);

  const itemsHtml = ord.items
    .map(
      (item) =>
        `<article class="orow orow--item" data-tone="cloud">` +
        `<div class="orow__media">${coffeeMedia(ctx, item.p, { sizes: "12rem" })}${item.qty > 1 ? badge(item.qty, `${item.qty} шт.`) : ""}</div>` +
        `<div class="orow__body"><div class="orow__head"><h2 class="orow__title"><a class="orow__link" href="${href(ctx, `coffee/${item.slug}/`)}">${esc(item.p.name)}</a></h2><p class="orow__sum">${rub(item.sum)}</p></div>` +
        `${meta([item.weight, item.grind, item.roastText, item.qty > 1 ? `${item.qty} × ${rub(item.price)}` : ""])}</div></article>`
    )
    .join("");

  const trackHtml =
    ord.status === "roasting"
      ? `<p class="otrack otrack--wait">Трек-номер СДЭК появится, когда передадим заказ в доставку</p>`
      : `<ul class="otrack"><li><a class="iconlink" href="https://www.cdek.ru/ru/tracking?order_id=${encodeURIComponent(ord.track)}" target="_blank" rel="noopener">${icon("arrow-out")}<span>Отслеживание у СДЭК</span></a></li>` +
        `<li class="otrack__num"><span>Трек-номер:</span><button class="iconlink" type="button" data-copy="${esc(ord.track)}" aria-label="Скопировать трек-номер ${esc(ord.track)}">${icon("copy")}<span>${esc(ord.track)}</span></button></li></ul>`;

  const aside = panel(
    [
      {
        title: "Получатель",
        html: `<p>${esc(ord.recipient.name)}</p><p>${esc(ord.recipient.phone)}</p><p>${esc(ord.recipient.email)}</p>`
      },
      {
        title: ord.delivery.type === "Самовывоз" ? "Самовывоз" : `Доставка ${ord.delivery.type.toLowerCase()}`,
        html: `<p>${esc(ord.delivery.address)}</p>${ord.comment ? `<p class="panel__label">Комментарий</p><p class="panel__hint">${esc(ord.comment)}</p>` : ""}`
      },
      {
        title: ord.payment.type,
        html: `<p class="panel__ok">${icon("check")}<span>${ord.payment.paid ? "Оплачено" : "Ожидает оплаты"}</span></p>`
      },
      {
        html:
          rows(
            [
              [`${ord.count} ${plural(ord.count, "товар", "товара", "товаров")}`, rub(ord.goods)],
              ["Доставка", rub(ord.delivery.price)],
              ...(ord.spent ? [["Списано зернышек", `−${rub(ord.spent)}`]] : [])
            ],
            "prows--lines"
          ) + `<div class="panel__total"><span>Итого</span><span class="panel__sum">${rub(ord.total)}</span></div>`
      }
    ],
    { label: "Подробности заказа" }
  );

  const body =
    `<section class="section section--first shop" data-ground="paper" aria-labelledby="order-title"${fbAccountAttr(acc)}><div class="col"><div class="shop__grid"><div class="shop__main">` +
    `${pageHead({ title: `Заказ ${ord.id}`, id: "order-title", line: true, sub: `<div class="ostate"><p class="${cls("status", `status--${ord.statusKind}`)}">${esc(ord.statusText)}</p>${trackHtml}</div>` })}` +
    `<div class="sr">${meta([`Оформлен ${dateTime(ord.date)}`])}</div>` +
    `<div class="orows orows--items">${itemsHtml}</div>` +
    `${orderFeedbackSection(ctx, acc, ord)}` +
    `<p class="order__back"><a class="iconlink" href="${href(ctx, "account/orders/")}">${icon("arrow-left")}<span>Все заказы</span></a></p>` +
    `</div>${aside}</div></div></section>`;

  return page(ctx, {
    title: `Заказ ${ord.id} — QQ Coffee`,
    description: `Заказ ${ord.id} от ${dateShort(ord.date)}.`,
    main: "order-page",
    body
  });
}

function tasteMapFigure(ctx, acc) {
  const F = acc.fb.F;
  const S = acc.fb.S;
  const latest = S.trail.at(-1);
  const bySlug = productMap(ctx.products);
  const purchased = new Set(acc.purchases.map((x) => x.slug));
  const list = F.coffees.filter((c) => !c.decaf && bySlug.has(c.slug));

  const ptAttrs = (c) => `cx="${(c.map.u * 110).toFixed(2)}" cy="${(c.map.v * 100).toFixed(2)}"`;
  const ellAttrs = (r) =>
    `cx="${(r.u * 110).toFixed(2)}" cy="${(r.v * 100).toFixed(2)}" rx="${Math.max(3, r.ru * 110).toFixed(2)}" ry="${Math.max(3, r.rv * 100).toFixed(2)}"`;

  const dotsHtml = [...list.filter((c) => !purchased.has(c.slug)), ...list.filter((c) => purchased.has(c.slug))]
    .map(
      (c) =>
        `<a class="mymap__dot${purchased.has(c.slug) ? " mymap__dot--mine" : ""}" href="${href(ctx, `coffee/${c.slug}/`)}" data-dot="${esc(c.slug)}" aria-label="${esc(c.name)}${purchased.has(c.slug) ? ", вы брали" : ""}"><circle class="mymap__hit" ${ptAttrs(c)} r="5"/><circle class="mymap__pt" ${ptAttrs(c)} r="2.4"/></a>`
    )
    .join("");

  const tipsHtml = list
    .map((c) => {
      const product = bySlug.get(c.slug);
      const photo = photoOf(ctx, product);
      const hasShot = !photo && hasPackshot(c.slug);
      const imgHtml = photo
        ? picture(photo[0], "", { sizes: "120px", decorative: true })
        : hasShot
          ? picture(`shot-${c.slug}`, "", { sizes: "120px", decorative: true })
          : `<img src="${packSrc(c.slug, 512)}" alt="" width="512" height="512" loading="lazy" decoding="async">`;
      const tipCls = cls("mymap__tip", photo && "mymap__tip--photo", hasShot && "mymap__tip--scene");
      return `<a class="${tipCls}" href="${href(ctx, `coffee/${c.slug}/`)}" data-tip="${esc(c.slug)}" tabindex="-1" aria-hidden="true" hidden><span class="mymap__img">${imgHtml}</span><span class="mymap__name">${esc(c.name)}</span></a>`;
    })
    .join("");

  const trailPoints = S.trail.map((pt) => `${(pt.u * 110).toFixed(2)},${(pt.v * 100).toFixed(2)}`).join(" ");
  return (
    `<figure class="mymap" data-fb-map aria-label="Ваш вкус на карте кофе QQ"><div class="mymap__box">` +
    `<svg class="mymap__svg" viewBox="0 0 110 100" focusable="false">` +
    `<ellipse class="mymap__area" data-fb-area ${ellAttrs(S.area)} aria-hidden="true"/>` +
    `<polyline class="mymap__trail" data-fb-trail points="${trailPoints}" aria-hidden="true"/>` +
    `<g>${dotsHtml}</g>` +
    `<path class="mymap__now" data-fb-now transform="translate(${(latest.u * 110).toFixed(2)} ${(latest.v * 100).toFixed(2)})" d="M-2.6 0H2.6M0 -2.6V2.6" aria-hidden="true"/></svg>` +
    `<span class="mymap__axis mymap__axis--up" aria-hidden="true">Плотнее</span>` +
    `<span class="mymap__axis mymap__axis--down" aria-hidden="true">Легче</span>` +
    `<span class="mymap__axis mymap__axis--left" aria-hidden="true">Мягче</span>` +
    `<span class="mymap__axis mymap__axis--right" aria-hidden="true">Ярче</span>` +
    `${tipsHtml}</div></figure>`
  );
}

function fbPromptSection(ctx, acc) {
  const prompt = promptOf(acc.fb.S, acc.fb.lite, acc.fb.today, acc.fb.F);
  return (
    `<section class="part fbprompt" data-fb-prompt data-fb-key="${esc(prompt?.key || "")}" aria-labelledby="fbp-title"${prompt ? "" : " hidden"}>` +
    `<div class="fbprompt__box" data-tone="cloud"><div class="fbprompt__words">` +
    `<h2 class="fbprompt__title" id="fbp-title" data-fb-prompt-title>${esc(prompt?.title || "")}</h2>` +
    `<p class="fbprompt__text">${esc(acc.fb.F.words.prompt)}</p></div>` +
    `<a class="btn btn--text fbprompt__go" href="${href(ctx, `account/orders/${prompt?.order || acc.orders[0].id}/`)}#feedback" data-fb-prompt-link>Ответить</a>` +
    `<button class="fbprompt__close" type="button" aria-label="Скрыть вопрос" data-fb-prompt-close>${icon("close")}</button></div></section>`
  );
}

function nextCoffeeSection(ctx, acc) {
  const F = acc.fb.F;
  const S = acc.fb.S;
  const bySlug = productMap(ctx.products);
  const picks = S.next.picks;
  const pickedSet = new Set(picks.map((p) => p.slug));
  const orderedSlugs = [...picks.map((p) => p.slug), ...F.coffees.map((c) => c.slug).filter((s) => !pickedSet.has(s) && bySlug.has(s))];

  const itemsHtml = orderedSlugs
    .map((slug) => {
      const pick = picks.find((p) => p.slug === slug);
      return `<div class="next__item" data-fb-item="${esc(slug)}"${pick ? "" : " hidden"}><p class="next__tag" data-fb-tag>${esc(pick?.label || "")}</p>${card({ ...ctx, page: "next" }, bySlug.get(slug), { size: "third", text: pick?.text || "", choose: true })}</div>`;
    })
    .join("");

  return `<section class="part fbnext" id="next" aria-labelledby="next-title" data-fb-next><h2 class="part__title" id="next-title">Следующий кофе</h2><p class="fbnext__lead" data-fb-lead>${esc(S.next.lead)}</p><div class="next__grid fbnext__grid" style="--n: 3">${itemsHtml}</div></section>`;
}

function orderFeedbackSection(ctx, acc, ord) {
  const F = acc.fb.F;
  const words = F.words;
  const axes = F.rules.axes;
  const S = acc.fb.S;
  const ask = acc.fb.asks.find((a) => a.id === ord.id);

  if (ord.status !== "delivered") {
    return `<section class="fbs" id="feedback" aria-labelledby="fb-title"><h2 class="fbs__title" id="fb-title">${esc(words.title)}</h2><p class="fbs__lead">${esc(words.later)}</p></section>`;
  }

  const waitHtml = ask?.wait
    ? `<p class="fbs__wait" data-fb-wait>${esc(words.wait.replace("{n}", `${ask.wait} ${plural(ask.wait, "день", "дня", "дней")}`))}</p>`
    : "";
  const coffeeBySlug = new Map(F.coffees.map((c) => [c.slug, c]));

  const formsHtml = ord.items
    .map((item) => {
      const formId = `fb-${ord.id}-${item.slug}`;
      const existing = S.byKey.get(`${ord.id}/${item.slug}`) || null;
      const defaults = formStart(S, item, F);
      const issueAns = S.answers.find((x) => x.issue && x.order === ord.id && x.slug === item.slug) || null;
      const method = existing?.method || defaults.method;
      const reply = existing ? replyOf(S, acc.fb.lite, existing, F) : null;
      const coffeeEntry = coffeeBySlug.get(item.slug);
      const askUnusual = (coffeeEntry?.position.unusual ?? 0) >= axes.unusual.askFrom;

      const renderAxisRow = (axis) => {
        const opts = ["less", "ok", "more"]
          .map(
            (val) =>
              `<label><input type="radio" name="${axis}" value="${val}"${!existing?.issue && existing?.[axis] === val ? " checked" : ""}${axes[axis].need ? " required" : ""}><span>${esc(axes[axis][val])}</span></label>`
          )
          .join("");
        return (
          `<fieldset class="fb__row"><legend class="fb__label">${esc(axes[axis].title)}</legend>` +
          `${axes[axis].hint ? `<p class="fb__hint">${esc(axes[axis].hint)}</p>` : ""}` +
          `<div class="seg seg--3">${opts}</div></fieldset>`
        );
      };

      const methodOpts = Object.entries(F.methods)
        .map(([mId, m]) => `<option value="${esc(mId)}"${mId === method ? " selected" : ""}>${esc(m.ru)}</option>`)
        .join("");
      const issueOpts = Object.entries(F.rules.issues)
        .map(
          ([key, spec]) =>
            `<label class="ropt"><input type="radio" name="issue" value="${esc(key)}"${issueAns?.issue === key ? " checked" : ""}><span>${esc(spec.label)}</span></label>`
        )
        .join("");
      const needOpts = Object.entries(F.rules.issues.grind.need)
        .map(
          ([key, [label]]) =>
            `<label class="ropt"><input type="radio" name="need" value="${esc(key)}"${issueAns?.need === key ? " checked" : ""}><span>${esc(label)}</span></label>`
        )
        .join("");

      return (
        `<form class="fb" id="${esc(formId)}" data-fb-form data-order="${esc(ord.id)}" data-slug="${esc(item.slug)}" data-tone="cloud" action="#">` +
        `<div class="fb__head"><h3 class="fb__name"><a class="fb__link" href="${href(ctx, `coffee/${item.slug}/`)}">${esc(item.p.name)}</a></h3>${meta([item.weight, item.grind, item.roastText])}</div>` +
        `<div class="fb__ask" data-fb-ask${existing ? " hidden" : ""}>` +
        `<div class="fb__how"><div class="fb__method"><label class="fb__label" for="${esc(formId)}-m">${esc(words.method)}</label>` +
        `<span class="fb__select"><select class="fcell__input" id="${esc(formId)}-m" name="method"><option value="">Выберите</option>${methodOpts}</select>${icon("chevron-down", 'class="fb__chevron"')}</span></div>` +
        `<label class="choice choice--check fb__milk"><input class="box" type="checkbox" name="milk" value="yes"${(existing ? existing.milk : defaults.milk) ? " checked" : ""}><span>${esc(words.milk)}</span></label></div>` +
        `${renderAxisRow("bright")}${renderAxisRow("body")}${askUnusual ? renderAxisRow("unusual") : ""}` +
        `<details class="rform__other fb__other"${issueAns ? " open" : ""}><summary>${esc(words.otherSummary)}</summary><p>${esc(words.otherHint)}</p>` +
        `<fieldset class="fb__issues"><legend class="sr">${esc(words.otherSummary)}</legend><div class="ropts">${issueOpts}</div></fieldset>` +
        `<fieldset class="fb__need" data-fb-need${issueAns?.issue === "grind" ? "" : " hidden"}><legend class="fb__label">${esc(F.rules.issues.grind.ask)}</legend><div class="ropts">${needOpts}</div></fieldset></details>` +
        `<div class="fb__send"><button class="btn btn--text" type="submit">${esc(words.send)}</button></div></div>` +
        `<div class="fb__reply" data-fb-reply tabindex="-1"${reply ? "" : " hidden"}>${reply ? replyHtml(reply, item.slug, F, href(ctx, "")) : ""}</div></form>`
      );
    })
    .join("");

  return `<section class="fbs" id="feedback" aria-labelledby="fb-title"><h2 class="fbs__title" id="fb-title">${esc(words.title)}</h2><p class="fbs__lead">${esc(words.lead)}</p>${waitHtml}<div class="fbs__list">${formsHtml}</div></section>`;
}

export const orderIds = (products) => account(products).orders.map((o) => o.id);
