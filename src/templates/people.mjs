// «Впечатления» & «Вопросы» section and dialogs on coffee product pages.
import { esc, read, plural, MONTHS } from "./util.mjs";
import { dialog, paneltabs } from "./blocks.mjs";
import { account } from "./account-data.mjs";

const D = read("src/data/people.json"), PAGE = new Map(D.coffees.map((c) => [c.slug, c])), PERSON = new Map(D.people.map((p) => [p.id, p]));
const A = D.answers, M = D.methods, W = { bright: 1, body: 0.75, unusual: 0.85 };
const CLOSE = [[0.8, "Очень похожие вкусы"], [1.6, "Похожие вкусы"], [Infinity, "Разные вкусы"]];
export const TITLE = "Впечатления";

const day = (iso) => { const d = new Date(iso + "T00:00:00Z"); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
const initials = (name) => name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const gap = (a, b) => Math.sqrt(Object.keys(W).reduce((s, k) => s + (W[k] * (a[k] - b[k])) ** 2, 0));

let mine;
const visitor = (products) => (mine !== undefined ? mine : (mine = account(products).orders.length ? { ...account(products).fb.st.region.center } : null));

function closeness(them, you) {
  const g = gap(them, you), fill = Math.max(0.08, Math.min(1, 1 - g / 2.5));
  return `<p class="buyer__close"><span class="buyer__meter" aria-hidden="true"><i style="--fill: ${fill.toFixed(2)}"></i></span>${CLOSE.find(([max]) => g < max)[1]}</p>`;
}

export function peopleLink(ctx, p) {
  const pg = PAGE.get(p.slug);
  if (!pg) return "";
  const n = pg.reviews.filter((r) => r.text).length;
  return `<p class="pstage__people"><a class="pstage__link" href="#people">${esc(n ? `${n} ${plural(n, "впечатление", "впечатления", "впечатлений")}` : "Впечатлений пока нет — расскажите первым")}</a></p>`;
}

export function people(ctx, p) {
  const pg = PAGE.get(p.slug);
  if (!pg) return "";
  const you = visitor(ctx.products), withText = pg.reviews.filter((r) => r.text);
  const acts = `<button class="btn btn--text people__act" type="button" data-for="stories" data-dialog="review-${p.slug}">Поделиться впечатлениями</button><button class="btn btn--text people__act" type="button" data-for="questions" data-dialog="ask-${p.slug}">Задать вопрос</button>`;
  return `<section class="section people" id="people" data-ground="paper" aria-label="${TITLE} и вопросы" data-people data-close="${esc(JSON.stringify({ w: W, close: CLOSE.map(([m, t]) => [Number.isFinite(m) ? m : 99, t]) }))}">
  <div class="col">
    <div class="people__bar">${paneltabs([[TITLE, "stories"], ["Вопросы", "questions"]], { label: `${TITLE} и вопросы`, name: "people" })}<div class="people__actions">${acts}</div></div>
    <div class="people__panel" id="people-stories" role="tabpanel" aria-labelledby="people-tab-stories">${withText.length ? `<ul class="buyers">${withText.map((r) => review(r, you)).join("")}</ul>` : `<p class="people__empty">Пили этот кофе? Расскажите, как заваривали и как он вам: следующему будет проще выбрать.</p>`}</div>
    <div class="people__panel" id="people-questions" role="tabpanel" aria-labelledby="people-tab-questions" hidden><p class="people__empty">Вопросов пока нет. Спросите, как его заварить, под какую обжарку брать или чем он отличается от другого: ответит обжарщик QQ.</p></div>
  </div>${writeDialog(p)}${askDialog(p)}
</section>`;
}

function review(r, you) {
  const p = PERSON.get(r.who), pos = [p.pos.bright, p.pos.body, p.pos.unusual].map((x) => +x.toFixed(3)).join(",");
  return `<li class="buyer" data-g="${M[r.method].group}"${r.milk ? " data-milk" : ""} data-pos="${pos}"><span class="buyer__avatar" aria-hidden="true">${esc(initials(p.name))}</span><div class="buyer__main"><h3 class="buyer__name">${esc(p.name)}</h3>${you ? closeness(p.pos, you) : ""}${r.text ? `<p class="buyer__text">${esc(r.text)}</p>` : ""}${r.reply ? `<p class="buyer__reply">${esc(r.reply)}</p>` : ""}<p class="buyer__date">${day(r.date)} · после ${r.cups} ${plural(r.cups, "чашки", "чашек", "чашек")}</p></div></li>`;
}

function writeDialog(p) {
  const id = `review-${p.slug}`, req = `<span class="rform__req" aria-hidden="true">*</span>`;
  const opt = (name, value, text, type = "radio", extra = "") => `<label class="ropt"><input type="${type}" name="${name}" value="${esc(value)}"${extra}><span>${esc(text)}</span></label>`;
  const fs = (legend, inner) => `<fieldset class="rform__set"><legend class="fcell__label">${legend}</legend>${inner}</fieldset>`;
  const three = (axis, need = true) => fs(`${A[axis].title}${need ? req : ""}`, `<div class="seg seg--3">${["less", "ok", "more"].map((k) => `<label><input type="radio" name="${axis}" value="${k}"${need ? " required" : ""}><span>${A[axis][k]}</span></label>`).join("")}</div>`);
  const body = `<form class="form form--dialog rform" data-tone="cloud" data-review-form data-coffee="${esc(p.name)}" action="#">
    <div class="fcell">${fs(`Как заваривали${req}`, `<div class="ropts">${Object.entries(M).map(([k, m]) => opt("method", k, m.label, "radio", " required")).join("")}</div><label class="choice choice--check rform__milk"><input class="box" type="checkbox" name="milk" value="yes"><span>С молоком</span></label>`)}</div>
    <div class="fcell rform__taste">${three("bright")}${three("body")}${three("unusual", false)}${p.descriptors.length ? fs("Какие ноты узнали", `<div class="ropts">${p.descriptors.map((d) => opt("heard", d, d, "checkbox")).join("")}</div>`) : ""}</div>
    <div class="fcell">${fs("Сколько чашек уже выпили", `<div class="ropts">${[["2", "1–2"], ["4", "3–5"], ["6", "6 и больше"]].map(([v, t]) => opt("cups", v, t)).join("")}</div>`)}</div>
    <div class="fcell"><label class="fcell__label" for="${id}-text">Пара слов о кофе</label><textarea class="fcell__input rform__text" id="${id}-text" name="text" rows="3" placeholder="Что понравилось, что бы поменяли, кому посоветуете"></textarea></div>
    <div class="fcell fcell--checks"><label class="choice choice--check"><input class="box" type="checkbox" name="consent" required><span>Согласен(на), что впечатление будет видно на сайте</span></label></div>
    <details class="fcell rform__other"><summary>Не про вкус: помол не подошёл или не как в описании</summary><p>Такие ответы не идут в счёт вкуса: их читает QQ и отвечает. Отметьте и напишите в поле «Пара слов о кофе».</p><div class="ropts">${opt("issue", "grind", "помол не подошёл")}${opt("issue", "described", "не как в описании")}</div></details>
    <button class="btn form__submit" type="submit">Отправить</button>
  </form>`;
  return dialog({ id, title: `${p.name} — впечатления`, body, wide: true });
}

function askDialog(p) {
  const id = `ask-${p.slug}`;
  return dialog({ id, title: `${p.name} — вопрос`, body: `<form class="form form--dialog rform" data-tone="cloud" data-review-form action="#"><div class="fcell"><label class="fcell__label" for="${id}-q">Ваш вопрос</label><textarea class="fcell__input rform__text" id="${id}-q" name="question" rows="4" required placeholder="Например: как заварить его в гейзере?"></textarea></div><div class="fcell"><label class="fcell__label" for="${id}-name">Имя</label><input class="fcell__input" id="${id}-name" name="name" autocomplete="given-name"></div><button class="btn form__submit" type="submit">Отправить</button></form>` });
}
