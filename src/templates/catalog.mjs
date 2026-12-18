// Catalog page: roast line, category tabs, filter menus + scenario checkboxes, quiz dialog, product grid.
import { page } from "./layout.mjs";
import { card } from "./components.mjs";
import { esc, icon, plural, productMap, read, roastCfg } from "./util.mjs";
import { menu } from "./blocks.mjs";
import { quizDialog } from "./quiz.mjs";

const byPopular = (a, b) =>
  b.tags.length - a.tags.length ||
  Number(b.line === "Special") - Number(a.line === "Special") ||
  String(b.created).localeCompare(String(a.created));

export function render(ctx) {
  const { site, products } = ctx;
  const choose = read("src/data/choose.json");
  const sorted = [...products].sort(byPopular);
  const inStock = choose.coffees.filter((c) => !c.out);
  const countMatching = (fn) => String(inStock.filter(fn).length);
  const chooseBySlug = new Map(choose.coffees.map((c) => [c.slug, c]));
  const prodBySlug = productMap(products);

  const uniqueRu = (extract) => [...new Set(products.flatMap(extract))].sort((a, b) => a.localeCompare(b, "ru"));
  const countries = uniqueRu((p) => p.countries);
  const processes = uniqueRu((p) => p.processes);

  const prices200 = products
    .flatMap((p) => p.weights.filter((w) => w.grams === 200).map((w) => w.price))
    .filter((price) => price != null);
  const minPrice = Math.min(...prices200);
  const maxPrice = Math.max(...prices200);

  const tabsHtml = site.catalog.tabs
    .map(
      ([label, id], idx) =>
        `<li><a class="tab" href="#${esc(id)}" data-tab="${esc(id)}"${idx === 0 ? ' aria-current="page"' : ""}>${esc(label)}</a></li>`
    )
    .join("");

  const axesHtml = choose.axes
    .map((axis) => {
      const opts = [
        ["low", axis.low.ru],
        ["", "все"],
        ["high", axis.high.ru]
      ]
        .map(
          ([val, label]) =>
            `<label class="switch__opt"><input type="radio" name="${esc(axis.id)}" value="${esc(val)}"${val ? "" : " checked"}><span>${esc(label)}</span></label>`
        )
        .join("");
      return `<fieldset class="switch"><legend class="switch__name">${esc(axis.ru)}</legend><div class="seg">${opts}</div></fieldset>`;
    })
    .join("");

  const tastesHtml = choose.tastes
    .map(
      (group) =>
        `<label class="option"><input class="box" type="checkbox" name="taste" value="${esc(group.id)}"><span>${esc(group.ru)}</span><span class="option__n" data-n>${countMatching((c) => c.tastes.includes(group.id))}</span></label>`
    )
    .join("");

  const featuresHtml = [
    ["type", "Моносорт"],
    ["type", "Смесь"],
    ["line", "Classic"],
    ["line", "Special"]
  ]
    .map(
      ([field, val]) =>
        `<label class="option"><input class="box" type="checkbox" name="${esc(field)}" value="${esc(val)}"><span>${esc(val)}</span><span class="option__n" data-n>${countMatching((c) => c[field] === val)}</span></label>`
    )
    .join("");

  const filterCells = [
    menu(
      "sort",
      "Сортировка",
      "radio",
      [
        ["popular", "Популярные"],
        ["new", "Новинки"],
        ["soft", "Мягче"],
        ["bright", "Ярче"],
        ["expensive", "Дороже"],
        ["cheap", "Дешевле"]
      ],
      { checked: "popular" }
    ),
    `<details class="filter" data-filter="price"><summary class="filter__summary"><span class="filter__caption">Цена</span><span class="filter__value" data-filter-value data-all="${minPrice} — ${maxPrice}">${minPrice} — ${maxPrice}</span></summary><fieldset class="filter__options filter__options--range"><legend class="sr">Цена за 200 г, ₽</legend><label class="option option--field"><span>от</span><input type="number" name="min" inputmode="numeric" min="${minPrice}" max="${maxPrice}" step="10" placeholder="${minPrice}"></label><label class="option option--field"><span>до</span><input type="number" name="max" inputmode="numeric" min="${minPrice}" max="${maxPrice}" step="10" placeholder="${maxPrice}"></label></fieldset></details>`,
    `<details class="filter filter--taste" data-filter="taste"><summary class="filter__summary"><span class="filter__caption">Вкус</span><span class="filter__value" data-filter-value data-all="Любой">Любой</span></summary><div class="filter__options filter__options--taste">${axesHtml}<fieldset class="filter__group"><legend class="sr">Во вкусе</legend>${tastesHtml}</fieldset></div></details>`,
    menu(
      "method",
      "Приготовление",
      "radio",
      [["", "Любое", "", String(inStock.length)], ...choose.methods.map((m) => [m.id, m.ru, "", countMatching((c) => c.methods[m.id].ok)])],
      { checked: "", summary: "Любое" }
    ),
    menu(
      "country",
      "Страна",
      "checkbox",
      countries.map((country) => [
        country,
        country,
        "",
        String(products.filter((p) => p.countries.includes(country) && !chooseBySlug.get(p.slug)?.out).length)
      ]),
      { summary: `${countries.length} ${plural(countries.length, "страна", "страны", "стран")}` }
    ),
    menu(
      "process",
      "Обработка",
      "checkbox",
      processes.map((proc) => [
        proc,
        proc,
        "",
        String(products.filter((p) => p.processes.includes(proc) && !chooseBySlug.get(p.slug)?.out).length)
      ]),
      { summary: `${processes.length} ${plural(processes.length, "тип", "типа", "типов")}` }
    ),
    `<details class="filter" data-filter="features"><summary class="filter__summary"><span class="filter__caption">Особенности</span><span class="filter__value" data-filter-value data-all="Любые">Любые</span></summary><fieldset class="filter__options"><legend class="sr">Особенности</legend>${featuresHtml}</fieldset></details>`
  ].join("");

  const chipsHtml =
    `<label class="check" data-you hidden><input class="box" type="checkbox" name="chip" value="you"><span>Для вас</span></label>` +
    choose.chips
      .map(
        (chip) =>
          `<label class="check"><input class="box" type="checkbox" name="chip" value="${esc(chip.id)}"><span>${esc(chip.ru)}</span></label>`
      )
      .join("");

  const chooseJson = JSON.stringify({
    methods: choose.methods,
    chips: read("data/choose.json").chips.map(({ id, ru, when, miss, why }) => ({ id, ru, when, miss, why })),
    axes: choose.axes,
    tastes: choose.tastes,
    dist: choose.dist,
    coffees: choose.coffees.map((c) => ({ ...c, short: prodBySlug.get(c.slug)?.short || "" }))
  }).replace(/</g, "\\u003c");

  const cardsHtml = sorted
    .map((item, idx) =>
      card(ctx, item, {
        size: idx < site.catalog.featuredCount ? "half" : "third",
        heading: 2,
        wait: true,
        choose: true
      })
    )
    .join("");

  const body = `<section class="section section--first catalog" data-ground="paper" aria-labelledby="catalog-title"><div class="col">
    <h1 class="sr" id="catalog-title">${esc(site.catalog.title)}</h1>
    <ul class="catalog__info" data-roast="${roastCfg(site)}"><li>${icon("roast")}<span data-roast-hours>До обжарки — скоро</span></li><li>${icon("truck")}<span data-ship-date>Передадим в доставку на следующий рабочий день после обжарки</span></li></ul>
    <nav class="tabs" aria-label="Категории"><ul>${tabsHtml}</ul></nav>
    <form class="filters" data-filters aria-label="Выбор кофе">
      <div class="filters__bar"><button class="btn btn--text filters__quiz" type="button" data-dialog="quiz">Подобрать кофе</button><div class="filters__row">${filterCells}</div></div>
      <fieldset class="filters__checks"><legend class="sr">Что хочется</legend>${chipsHtml}<button class="filters__reset" type="reset" data-reset hidden>Сбросить всё</button></fieldset>
      <p class="sr" role="status" data-status></p><button class="sr" type="submit" tabindex="-1">Показать</button>
    </form>
    <script type="application/json" id="choose-data">${chooseJson}</script>
    ${quizDialog(ctx)}
    <div class="grid grid--catalog" data-grid data-rise>
      <h2 class="grid__head" data-head="exact" hidden>Точно таких нет</h2>
      ${cardsHtml}
      <h2 class="grid__head" data-head="near" hidden>Похожие</h2>
    </div>
    <p class="catalog__soon" id="catalog-end" data-soon hidden>Скоро здесь <span data-soon-what>появится новый раздел</span>. А пока — <a class="link" href="#all" data-tab="all">весь кофе</a>.</p>
  </div></section>`;

  return page(ctx, {
    title: "Каталог — QQ Coffee",
    description: "Весь кофе QQ: моносорта и смеси, Classic и Special, для кофемашины, гейзера, турки, воронки и френч-пресса.",
    main: "catalog-page",
    expect: "#catalog-end",
    body
  });
}
