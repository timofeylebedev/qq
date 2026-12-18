// «Впечатления» & «Вопросы» section and dialogs on coffee product pages.
import { esc, formatDayUTC, plural, read } from "./util.mjs";
import { dialog, paneltabs } from "./blocks.mjs";
import { account } from "./account-data.mjs";

const PEOPLE_DATA = read("src/data/people.json");
const PAGE_BY_SLUG = new Map(PEOPLE_DATA.coffees.map((c) => [c.slug, c]));
const PERSON_BY_ID = new Map(PEOPLE_DATA.people.map((p) => [p.id, p]));
const ANSWERS = PEOPLE_DATA.answers;
const METHODS = PEOPLE_DATA.methods;

const CLOSE_WEIGHTS = { bright: 1, body: 0.75, unusual: 0.85 };
const CLOSE_BANDS = [
  [0.8, "Очень похожие вкусы"],
  [1.6, "Похожие вкусы"],
  [Infinity, "Разные вкусы"]
];

export const TITLE = "Впечатления";

const initialsOf = (name) =>
  name
    .split(" ")
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

const tasteGap = (a, b) =>
  Math.sqrt(Object.keys(CLOSE_WEIGHTS).reduce((sum, axis) => sum + (CLOSE_WEIGHTS[axis] * (a[axis] - b[axis])) ** 2, 0));

function visitorCenter(products) {
  const acc = account(products);
  return acc.orders.length ? { ...acc.fb.st.region.center } : null;
}

function closenessHtml(them, you) {
  const gap = tasteGap(them, you);
  const fill = Math.max(0.08, Math.min(1, 1 - gap / 2.5));
  const label = CLOSE_BANDS.find(([max]) => gap < max)?.[1] || CLOSE_BANDS.at(-1)[1];
  return `<p class="buyer__close"><span class="buyer__meter" aria-hidden="true"><i style="--fill: ${fill.toFixed(2)}"></i></span>${esc(label)}</p>`;
}

export function peopleLink(ctx, product) {
  const entry = PAGE_BY_SLUG.get(product.slug);
  if (!entry) return "";
  const count = entry.reviews.filter((r) => r.text).length;
  const label = count
    ? `${count} ${plural(count, "впечатление", "впечатления", "впечатлений")}`
    : "Впечатлений пока нет — расскажите первым";
  return `<p class="pstage__people"><a class="pstage__link" href="#people">${esc(label)}</a></p>`;
}

export function people(ctx, product) {
  const entry = PAGE_BY_SLUG.get(product.slug);
  if (!entry) return "";
  const you = visitorCenter(ctx.products);
  const stories = entry.reviews.filter((r) => r.text);
  const closePayload = esc(
    JSON.stringify({
      w: CLOSE_WEIGHTS,
      close: CLOSE_BANDS.map(([max, label]) => [Number.isFinite(max) ? max : 99, label])
    })
  );

  const actionsHtml =
    `<button class="btn btn--text people__act" type="button" data-for="stories" data-dialog="review-${esc(product.slug)}">Поделиться впечатлениями</button>` +
    `<button class="btn btn--text people__act" type="button" data-for="questions" data-dialog="ask-${esc(product.slug)}">Задать вопрос</button>`;

  const storiesPanel = stories.length
    ? `<ul class="buyers">${stories.map((rev) => renderReview(rev, you)).join("")}</ul>`
    : `<p class="people__empty">Пили этот кофе? Расскажите, как заваривали и как он вам: следующему будет проще выбрать.</p>`;

  return `<section class="section people" id="people" data-ground="paper" aria-label="${TITLE} и вопросы" data-people data-close="${closePayload}">
  <div class="col">
    <div class="people__bar">${paneltabs([[TITLE, "stories"], ["Вопросы", "questions"]], { label: `${TITLE} и вопросы`, name: "people" })}<div class="people__actions">${actionsHtml}</div></div>
    <div class="people__panel" id="people-stories" role="tabpanel" aria-labelledby="people-tab-stories">${storiesPanel}</div>
    <div class="people__panel" id="people-questions" role="tabpanel" aria-labelledby="people-tab-questions" hidden><p class="people__empty">Вопросов пока нет. Спросите, как его заварить, под какую обжарку брать или чем он отличается от другого: ответит обжарщик QQ.</p></div>
  </div>${reviewDialog(product)}${questionDialog(product)}
</section>`;
}

function renderReview(review, you) {
  const person = PERSON_BY_ID.get(review.who);
  const posAttr = [person.pos.bright, person.pos.body, person.pos.unusual].map((v) => +v.toFixed(3)).join(",");
  return (
    `<li class="buyer" data-g="${esc(METHODS[review.method].group)}"${review.milk ? " data-milk" : ""} data-pos="${posAttr}">` +
    `<span class="buyer__avatar" aria-hidden="true">${esc(initialsOf(person.name))}</span>` +
    `<div class="buyer__main"><h3 class="buyer__name">${esc(person.name)}</h3>` +
    `${you ? closenessHtml(person.pos, you) : ""}` +
    `${review.text ? `<p class="buyer__text">${esc(review.text)}</p>` : ""}` +
    `${review.reply ? `<p class="buyer__reply">${esc(review.reply)}</p>` : ""}` +
    `<p class="buyer__date">${formatDayUTC(review.date)} · после ${review.cups} ${plural(review.cups, "чашки", "чашек", "чашек")}</p>` +
    `</div></li>`
  );
}

function reviewDialog(product) {
  const id = `review-${product.slug}`;
  const reqMark = '<span class="rform__req" aria-hidden="true">*</span>';
  const opt = (name, value, label, type = "radio", extra = "") =>
    `<label class="ropt"><input type="${type}" name="${esc(name)}" value="${esc(value)}"${extra}><span>${esc(label)}</span></label>`;
  const fieldset = (legendHtml, inner) =>
    `<fieldset class="rform__set"><legend class="fcell__label">${legendHtml}</legend>${inner}</fieldset>`;
  const axisRow = (axis, required = true) => {
    const opts = ["less", "ok", "more"]
      .map(
        (key) =>
          `<label><input type="radio" name="${axis}" value="${key}"${required ? " required" : ""}><span>${esc(ANSWERS[axis][key])}</span></label>`
      )
      .join("");
    return fieldset(`${esc(ANSWERS[axis].title)}${required ? reqMark : ""}`, `<div class="seg seg--3">${opts}</div>`);
  };

  const methodOpts = Object.entries(METHODS)
    .map(([key, method]) => opt("method", key, method.label, "radio", " required"))
    .join("");
  const descriptorOpts = product.descriptors.length
    ? fieldset("Какие ноты узнали", `<div class="ropts">${product.descriptors.map((d) => opt("heard", d, d, "checkbox")).join("")}</div>`)
    : "";
  const cupsOpts = [
    ["2", "1–2"],
    ["4", "3–5"],
    ["6", "6 и больше"]
  ]
    .map(([val, label]) => opt("cups", val, label))
    .join("");

  const body = `<form class="form form--dialog rform" data-tone="cloud" data-review-form data-coffee="${esc(product.name)}" action="#">
    <div class="fcell">${fieldset(`Как заваривали${reqMark}`, `<div class="ropts">${methodOpts}</div><label class="choice choice--check rform__milk"><input class="box" type="checkbox" name="milk" value="yes"><span>С молоком</span></label>`)}</div>
    <div class="fcell rform__taste">${axisRow("bright")}${axisRow("body")}${axisRow("unusual", false)}${descriptorOpts}</div>
    <div class="fcell">${fieldset("Сколько чашек уже выпили", `<div class="ropts">${cupsOpts}</div>`)}</div>
    <div class="fcell"><label class="fcell__label" for="${esc(id)}-text">Пара слов о кофе</label><textarea class="fcell__input rform__text" id="${esc(id)}-text" name="text" rows="3" placeholder="Что понравилось, что бы поменяли, кому посоветуете"></textarea></div>
    <div class="fcell fcell--checks"><label class="choice choice--check"><input class="box" type="checkbox" name="consent" required><span>Согласен(на), что впечатление будет видно на сайте</span></label></div>
    <details class="fcell rform__other"><summary>Не про вкус: помол не подошёл или не как в описании</summary><p>Такие ответы не идут в счёт вкуса: их читает QQ и отвечает. Отметьте и напишите в поле «Пара слов о кофе».</p><div class="ropts">${opt("issue", "grind", "помол не подошёл")}${opt("issue", "described", "не как в описании")}</div></details>
    <button class="btn form__submit" type="submit">Отправить</button>
  </form>`;

  return dialog({ id, title: `${product.name} — впечатления`, body, wide: true });
}

function questionDialog(product) {
  const id = `ask-${product.slug}`;
  const body =
    `<form class="form form--dialog rform" data-tone="cloud" data-review-form action="#">` +
    `<div class="fcell"><label class="fcell__label" for="${esc(id)}-q">Ваш вопрос</label><textarea class="fcell__input rform__text" id="${esc(id)}-q" name="question" rows="4" required placeholder="Например: как заварить его в гейзере?"></textarea></div>` +
    `<div class="fcell"><label class="fcell__label" for="${esc(id)}-name">Имя</label><input class="fcell__input" id="${esc(id)}-name" name="name" autocomplete="given-name"></div>` +
    `<button class="btn form__submit" type="submit">Отправить</button></form>`;
  return dialog({ id, title: `${product.name} — вопрос`, body });
}
