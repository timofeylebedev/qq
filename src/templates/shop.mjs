// Shop pages: cart, favourites, and three-step checkout.
import { head, page } from "./layout.mjs";
import { card } from "./components.mjs";
import { check, coffeeMedia, field, pageHead, panel, radio, rows } from "./blocks.mjs";
import { esc, href, icon, productMap, roastCfg, rub } from "./util.mjs";
import { account } from "./account-data.mjs";

function catalogDataScript(ctx) {
  const payload = ctx.products.map((p) => ({
    slug: p.slug,
    name: p.name,
    href: href(ctx, `coffee/${p.slug}/`),
    line: p.line,
    weights: p.weights.map((w) => [w.label, w.price]),
    grind: p.grind,
    roasts: p.roasts.map((r) => [r.use, r.level || r.use]),
    out: ctx.site.shop.unavailable.includes(p.slug)
  }));
  return `<script type="application/json" data-catalog>${JSON.stringify(payload).replace(/</g, "\\u003c")}</script>`;
}

export function cart(ctx) {
  const { site, products } = ctx;
  const acc = account(products);
  const courier = site.shop.delivery.find((d) => d.id === "courier");
  const bySlug = productMap(products);
  const freeFrom = site.shop.free;
  const cfg = roastCfg(site);
  const address = acc.addresses.find((a) => a.type === courier.title)?.address || acc.addresses[0].address;

  const mediaTemplates = products
    .map(
      (p) =>
        `<template data-media="${esc(p.slug)}">${coffeeMedia(ctx, p, { sizes: "(min-width: 64em) 30vw, (min-width: 48em) 50vw, 100vw" })}</template>`
    )
    .join("");

  const itemTemplates =
    `<template data-cart-item><article class="bitem" data-bag-item>` +
    `<div class="bitem__media" data-media-slot>` +
    `<div class="bitem__top"><label class="bitem__pick"><input class="box" type="checkbox" data-pick checked><span class="sr" data-pick-label>В заказ</span></label>` +
    `<span class="bitem__tools"><button class="fav" type="button" aria-pressed="false" aria-label="В избранное" data-fav>${icon("heart", 'class="i-off"')}${icon("heart-fill", 'class="i-on"')}</button>` +
    `<button class="bitem__remove" type="button" aria-label="Убрать из корзины" data-remove>${icon("close-round")}</button></span></div>` +
    `<div class="bitem__row"><div class="stepper" role="group" aria-label="Количество"><button type="button" data-step="-1" aria-label="Меньше">${icon("minus-round")}</button><output data-qty>1</output><button type="button" data-step="1" aria-label="Больше">${icon("plus-round")}</button></div><output class="bitem__price" data-sum></output></div>` +
    `</div>` +
    `<h3 class="bitem__name"><a data-name>Кофе</a></h3>` +
    `<div class="opts"><label class="opt"><span class="sr">Вес</span><select data-opt="weight"></select></label><label class="opt"><span class="sr">Помол</span><select data-opt="grind"></select></label><label class="opt"><span class="sr">Обжарка</span><select data-opt="roast"></select></label></div>` +
    `</article></template>` +
    `<template data-cart-gone><article class="gone" data-bag-item><div class="gone__media" data-media-slot></div>` +
    `<div class="gone__info"><div class="gone__head"><h3 class="gone__name"><a data-name>Кофе</a></h3>` +
    `<button class="bitem__remove" type="button" aria-label="Убрать из корзины" data-remove>${icon("close-round")}</button></div>` +
    `<a class="gone__similar" data-similar>Выбрать похожие${icon("arrow-right")}</a></div></article></template>`;

  const summary = panel(
    [
      {
        title: `Доставка ${courier.title.toLowerCase()}`,
        html:
          `<a class="panel__field" href="${href(ctx, "checkout/delivery/")}"><span><span class="panel__value">${esc(address)}</span><span class="panel__hint">${rub(courier.price)} • ${esc(courier.days)}</span></span>${icon("edit")}<span class="sr">Изменить адрес</span></a>` +
          `<div class="freebar" data-free="${freeFrom}"><div class="freebar__text"><span data-free-text>Бесплатно от ${rub(freeFrom)}</span><span class="panel__hint" data-roast="${cfg}"><span data-ship-date>Передадим в доставку на следующий рабочий день после обжарки</span></span></div><div class="freebar__track" aria-hidden="true"><span class="freebar__fill" data-free-fill></span></div></div>`
      },
      {
        title: "Оплата",
        html:
          `<fieldset class="seg"><legend class="sr">Когда оплатить</legend><label><input type="radio" name="pay" value="now" checked><span>Сразу</span></label><label><input type="radio" name="pay" value="later"><span>При получении</span></label></fieldset>` +
          `<label class="choice choice--check panel__beans"><input class="box" type="checkbox" name="beans" data-use-beans data-balance="${acc.beans.balance}"><span>Списать зернышки</span><span class="choice__aside">Доступно ${acc.beans.balance}</span></label>`
      },
      {
        html:
          rows(
            [
              ["Товары", rub(0), " data-goods"],
              ["Доставка", rub(courier.price), ` data-ship data-price="${courier.price}"`],
              ["Зернышки", "−0 ₽", " data-beans-row"]
            ],
            "prows--lines"
          ) +
          `<div class="panel__total"><span>Итого</span><output class="panel__sum" data-total>${rub(0)}</output></div>` +
          `<p class="panel__earn"><span>Начислим <span data-earn>0</span></span>${icon("bean")}<span class="sr">зернышек</span></p>`
      },
      {
        cls: "panel__part--actions",
        html: `<a class="btn btn--light panel__go" href="${href(ctx, "checkout/")}" data-checkout>Заказать</a><a class="panel__gift" href="${href(ctx, "checkout/")}#gift" data-checkout>Заказать в подарок</a>`
      }
    ],
    { label: "Ваш заказ", attrs: ` data-cart-summary data-earn-rate="${acc.beans.earn}"` }
  );

  const suggested = site.recommended.slugs.map((slug) => bySlug.get(slug)).filter(Boolean).slice(0, 4);

  const body =
    `<section class="section section--first shop" data-ground="paper" aria-labelledby="cart-title"><div class="col"><div class="shop__grid"><div class="shop__main">` +
    `${pageHead({
      title: "Корзина",
      id: "cart-title",
      countAttr: " data-cart-count",
      line: true,
      sub: `<div class="bagbar"><label class="choice choice--check"><input class="box" type="checkbox" data-cart-all checked><span>Выбрать все</span></label><button class="iconlink" type="button" data-cart-clear>${icon("close-round")}<span>Очистить</span></button><p class="bagbar__roast" data-roast="${cfg}">${icon("roast")}<span data-roast-hours>Обжариваем каждый будний день</span></p></div>`
    })}` +
    `<h2 class="sr">В заказе</h2><div class="grid grid--bag" data-cart-list></div>` +
    `<section class="part" data-cart-later hidden aria-labelledby="later-title"><h2 class="part__title" id="later-title">Отложенные</h2><div class="grid grid--bag" data-cart-later-list></div></section>` +
    `<section class="part" data-cart-gone-part hidden aria-labelledby="gone-title"><h2 class="part__title" id="gone-title">Нет в наличии</h2><div class="gones" data-cart-gone-list></div></section>` +
    `<div class="empty" data-cart-empty hidden><p class="empty__title">В корзине пока пусто</p><p>Выберите кофе в каталоге: мы обжарим его в ближайший будний день.</p><a class="btn" href="${href(ctx, "catalog/")}">В каталог</a></div>` +
    `</div>${summary}</div></div></section>` +
    `<section class="section similar" data-ground="paper" aria-labelledby="like-title"><div class="col">${head({ title: "Вам может понравиться", id: "like-title", center: true })}<div class="grid grid--wide">${suggested.map((item) => card({ ...ctx, page: "like" }, item, { size: "half" })).join("")}</div></div></section>` +
    `${itemTemplates}${mediaTemplates}${catalogDataScript(ctx)}`;

  return page(ctx, {
    title: "Корзина — QQ Coffee",
    description: "Ваша корзина QQ Coffee.",
    main: "cart-page",
    body
  });
}

export function favourites(ctx) {
  const { site, products } = ctx;
  const bySlug = productMap(products);
  const recommended = site.recommended.slugs.map((slug) => bySlug.get(slug)).filter(Boolean).slice(0, 3);

  const favCards = products
    .map((item) => card({ ...ctx, page: "fav" }, item, { size: "third", heading: 2, out: true }))
    .join("");
  const recCards = recommended.map((item) => card({ ...ctx, page: "rec" }, item, { size: "third" })).join("");

  const body =
    `<section class="section section--first favs" data-ground="paper" aria-labelledby="fav-title"><div class="col">` +
    `${pageHead({
      title: "Избранное",
      id: "fav-title",
      countAttr: " data-fav-count",
      line: true,
      sub: `<div class="bagbar" data-fav-bar><label class="sortby">${icon("sort")}<span class="sr">Порядок</span><select data-fav-sort><option value="date">По дате добавления</option><option value="cheap">Сначала дешевле</option><option value="expensive">Сначала дороже</option><option value="name">По названию</option></select></label><button class="iconlink bagbar__end" type="button" data-fav-clear>${icon("close-round")}<span>Очистить</span></button></div>`
    })}` +
    `<div class="grid grid--thirds" data-fav-grid>${favCards}</div>` +
    `<div class="empty" data-fav-empty hidden><p class="empty__title">В избранном пока пусто</p><p>Отмечайте сердцем кофе, который хотите попробовать, — он соберётся здесь.</p><a class="btn" href="${href(ctx, "catalog/")}">В каталог</a></div>` +
    `</div></section>` +
    `<section class="section section--after-line" data-ground="paper" aria-labelledby="rec-title"><div class="col">${head({ title: site.recommended.title, id: "rec-title", center: true })}<div class="grid grid--thirds">${recCards}</div></div></section>` +
    `${catalogDataScript(ctx)}`;

  return page(ctx, {
    title: "Избранное — QQ Coffee",
    description: "Кофе, который вы отметили сердцем.",
    main: "favs-page",
    expect: "#rec-title",
    body
  });
}

const checkoutPage = (ctx, { title, id, form, description }) =>
  page(ctx, {
    title: `${title} — QQ Coffee`,
    description,
    main: "checkout-page",
    body: `<section class="section section--first checkout" data-ground="paper" aria-labelledby="${esc(id)}"><div class="col">${pageHead({ title, id, line: true })}${form}</div></section>`
  });

export const checkoutSignIn = (ctx) =>
  checkoutPage(ctx, {
    title: "Авторизация",
    id: "signin-title",
    description: "Вход по телефону или почте, чтобы оформить заказ.",
    form:
      `<form class="signin" data-checkout-step="signin" data-next="${href(ctx, "checkout/details/")}" action="#" novalidate>` +
      `<div class="field field--big" data-tone="cloud"><label class="sr" for="signin-id" data-signin-label>Телефон</label>` +
      `<input id="signin-id" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 123 456 78 90" required data-signin-input>` +
      `<button type="submit" aria-label="Продолжить">${icon("arrow-right")}</button></div>` +
      `<button class="signin__switch" type="button" data-signin-switch data-other="Вход по телефону">Вход по Email</button></form>`
  });

export function checkoutDetails(ctx) {
  const selfFields = [
    { name: "first", label: "Имя", hint: "СДЭК спросит при выдаче товара", autocomplete: "given-name" },
    { name: "last", label: "Фамилия", hint: "СДЭК спросит при выдаче товара", autocomplete: "family-name" },
    { name: "phone", label: "Телефон", hint: "Для обновлений о статусе доставки", type: "tel", autocomplete: "tel" },
    { name: "email", label: "Email", hint: "Чтобы получить информацию о заказе", type: "email", autocomplete: "email" }
  ];
  const giftLabels = {
    first: ["Имя получателя", "СДЭК спросит при выдаче товара"],
    last: ["Фамилия получателя", "СДЭК спросит при выдаче товара"],
    phone: ["Телефон получателя", "Курьер позвонит получателю"],
    email: ["Ваш email", "Пришлём информацию о заказе вам"]
  };

  const fieldsHtml = selfFields
    .map((f) =>
      field({
        ...f,
        id: `co-${f.name}`,
        required: true,
        attrs: ` data-gift-label="${esc(giftLabels[f.name][0])}" data-gift-hint="${esc(giftLabels[f.name][1])}" data-self-label="${esc(f.label)}" data-self-hint="${esc(f.hint)}"`
      })
    )
    .join("");

  const form =
    `<form class="form" data-tone="cloud" data-checkout-step="details" data-next="${href(ctx, "checkout/delivery/")}" action="#">` +
    `<div class="form__head"><div class="subtabs subtabs--form" role="radiogroup" aria-label="Кому заказ">` +
    `<label class="subtabs__tab"><input class="sr" type="radio" name="for" value="self" checked data-for><span>Себе</span></label>` +
    `<label class="subtabs__tab"><input class="sr" type="radio" name="for" value="gift" data-for><span>В подарок</span></label></div></div>` +
    `${fieldsHtml}` +
    `<div class="fcell">${check("news", "Получать письма о скидках и новинках")}</div>` +
    `<button class="btn form__submit" type="submit">Продолжить</button></form>`;

  return checkoutPage(ctx, {
    title: "Ваши данные",
    id: "details-title",
    form,
    description: "Кому доставить заказ."
  });
}

export const checkoutDelivery = (ctx) =>
  checkoutPage(ctx, {
    title: "Оформление заказа",
    id: "delivery-title",
    description: "Доставка СДЭК курьером или в пункт выдачи.",
    form:
      `<form class="form" data-tone="cloud" data-checkout-step="delivery" action="#">` +
      `<div class="form__head"><h2 class="form__title">Доставка</h2></div>` +
      `${field({ name: "city", label: "Город", value: ctx.site.shop.city, autocomplete: "address-level2", id: "co-city" })}` +
      `<fieldset class="fcell"><legend class="fcell__label">Доставка СДЭК</legend>` +
      `${ctx.site.shop.delivery.map((d, idx) => radio("ship", d.id, d.title, `${rub(d.price)} • ${d.days}`, { checked: idx === 0 })).join("")}` +
      `</fieldset><button class="btn form__submit" type="submit">Продолжить</button></form>`
  });
