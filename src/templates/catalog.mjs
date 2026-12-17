// Catalog page: roast line, category tabs, filter menus + scenario checkboxes, quiz dialog, product grid.
import { page } from "./layout.mjs";
import { card } from "./components.mjs";
import { esc, icon, read, plural, roastCfg } from "./util.mjs";
import { menu } from "./blocks.mjs";
import { quizDialog } from "./quiz.mjs";

const popular = (a, b) => (b.tags.length - a.tags.length) || ((b.line === "Special") - (a.line === "Special")) || String(b.created).localeCompare(String(a.created));

export function render(ctx) {
  const { site, products } = ctx, C = read("src/data/choose.json"), list = [...products].sort(popular);
  const live = C.coffees.filter((c) => !c.out), cnt = (fn) => String(live.filter(fn).length), by = new Map(C.coffees.map((c) => [c.slug, c]));
  const uniq = (fn) => [...new Set(products.flatMap(fn))].sort((a, b) => a.localeCompare(b, "ru"));
  const countries = uniq((p) => p.countries), processes = uniq((p) => p.processes);
  const prices = products.flatMap((p) => p.weights.filter((w) => w.grams === 200).map((w) => w.price)).filter((x) => x != null);
  const minP = Math.min(...prices), maxP = Math.max(...prices);
  const tabs = site.catalog.tabs.map(([t, id], i) => `<li><a class="tab" href="#${id}" data-tab="${id}"${i === 0 ? ' aria-current="page"' : ""}>${esc(t)}</a></li>`).join("");

  const axes = C.axes.map((a) => `<fieldset class="switch"><legend class="switch__name">${esc(a.ru)}</legend><div class="seg">${[["low", a.low.ru], ["", "все"], ["high", a.high.ru]].map(([v, t]) => `<label class="switch__opt"><input type="radio" name="${a.id}" value="${v}"${v ? "" : " checked"}><span>${esc(t)}</span></label>`).join("")}</div></fieldset>`).join("");
  const tastes = C.tastes.map((t) => `<label class="option"><input class="box" type="checkbox" name="taste" value="${t.id}"><span>${esc(t.ru)}</span><span class="option__n" data-n>${cnt((c) => c.tastes.includes(t.id))}</span></label>`).join("");
  const feat = [["type", "Моносорт"], ["type", "Смесь"], ["line", "Classic"], ["line", "Special"]].map(([k, v]) => `<label class="option"><input class="box" type="checkbox" name="${k}" value="${v}"><span>${esc(v)}</span><span class="option__n" data-n>${cnt((c) => c[k] === v)}</span></label>`).join("");
  const cells = [
    menu("sort", "Сортировка", "radio", [["popular", "Популярные"], ["new", "Новинки"], ["soft", "Мягче"], ["bright", "Ярче"], ["expensive", "Дороже"], ["cheap", "Дешевле"]], { checked: "popular" }),
    `<details class="filter" data-filter="price"><summary class="filter__summary"><span class="filter__caption">Цена</span><span class="filter__value" data-filter-value data-all="${minP} — ${maxP}">${minP} — ${maxP}</span></summary><fieldset class="filter__options filter__options--range"><legend class="sr">Цена за 200 г, ₽</legend><label class="option option--field"><span>от</span><input type="number" name="min" inputmode="numeric" min="${minP}" max="${maxP}" step="10" placeholder="${minP}"></label><label class="option option--field"><span>до</span><input type="number" name="max" inputmode="numeric" min="${minP}" max="${maxP}" step="10" placeholder="${maxP}"></label></fieldset></details>`,
    `<details class="filter filter--taste" data-filter="taste"><summary class="filter__summary"><span class="filter__caption">Вкус</span><span class="filter__value" data-filter-value data-all="Любой">Любой</span></summary><div class="filter__options filter__options--taste">${axes}<fieldset class="filter__group"><legend class="sr">Во вкусе</legend>${tastes}</fieldset></div></details>`,
    menu("method", "Приготовление", "radio", [["", "Любое", "", String(live.length)], ...C.methods.map((m) => [m.id, m.ru, "", cnt((c) => c.methods[m.id].ok)])], { checked: "", summary: "Любое" }),
    menu("country", "Страна", "checkbox", countries.map((x) => [x, x, "", String(products.filter((p) => p.countries.includes(x) && !by.get(p.slug).out).length)]), { summary: `${countries.length} ${plural(countries.length, "страна", "страны", "стран")}` }),
    menu("process", "Обработка", "checkbox", processes.map((x) => [x, x, "", String(products.filter((p) => p.processes.includes(x) && !by.get(p.slug).out).length)]), { summary: `${processes.length} ${plural(processes.length, "тип", "типа", "типов")}` }),
    `<details class="filter" data-filter="features"><summary class="filter__summary"><span class="filter__caption">Особенности</span><span class="filter__value" data-filter-value data-all="Любые">Любые</span></summary><fieldset class="filter__options"><legend class="sr">Особенности</legend>${feat}</fieldset></details>`
  ].join("");
  const checks = `<label class="check" data-you hidden><input class="box" type="checkbox" name="chip" value="you"><span>Для вас</span></label>` + C.chips.map((k) => `<label class="check"><input class="box" type="checkbox" name="chip" value="${k.id}"><span>${esc(k.ru)}</span></label>`).join("");
  const json = JSON.stringify({
    methods: C.methods, chips: read("data/choose.json").chips.map(({ id, ru, when, miss, why }) => ({ id, ru, when, miss, why })), axes: C.axes, tastes: C.tastes, dist: C.dist,
    coffees: C.coffees.map((c) => ({ ...c, short: products.find((p) => p.slug === c.slug).short }))
  }).replace(/</g, "\\u003c");

  const body = `<section class="section section--first catalog" data-ground="paper" aria-labelledby="catalog-title"><div class="col">
    <h1 class="sr" id="catalog-title">${esc(site.catalog.title)}</h1>
    <ul class="catalog__info" data-roast="${roastCfg(site)}"><li>${icon("roast")}<span data-roast-hours>До обжарки — скоро</span></li><li>${icon("truck")}<span data-ship-date>Передадим в доставку на следующий рабочий день после обжарки</span></li></ul>
    <nav class="tabs" aria-label="Категории"><ul>${tabs}</ul></nav>
    <form class="filters" data-filters aria-label="Выбор кофе">
      <div class="filters__bar"><button class="btn btn--text filters__quiz" type="button" data-dialog="quiz">Подобрать кофе</button><div class="filters__row">${cells}</div></div>
      <fieldset class="filters__checks"><legend class="sr">Что хочется</legend>${checks}<button class="filters__reset" type="reset" data-reset hidden>Сбросить всё</button></fieldset>
      <p class="sr" role="status" data-status></p><button class="sr" type="submit" tabindex="-1">Показать</button>
    </form>
    <script type="application/json" id="choose-data">${json}</script>
    ${quizDialog(ctx)}
    <div class="grid grid--catalog" data-grid data-rise>
      <h2 class="grid__head" data-head="exact" hidden>Точно таких нет</h2>
      ${list.map((p, i) => card(ctx, p, { size: i < site.catalog.featuredCount ? "half" : "third", heading: 2, wait: true, choose: true })).join("")}
      <h2 class="grid__head" data-head="near" hidden>Похожие</h2>
    </div>
    <p class="catalog__soon" data-soon hidden>Скоро здесь <span data-soon-what></span>. А пока — <a class="link" href="#all" data-tab="all">весь кофе</a>.</p>
  </div></section>`;
  return page(ctx, { title: "Каталог — QQ Coffee", description: "Весь кофе QQ: моносорта и смеси, Classic и Special, для кофемашины, гейзера, турки, воронки и френч-пресса.", main: "catalog-page", body });
}
