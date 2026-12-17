// Build src/data/products.json from data/products.csv and data/prices.json.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";

const root = resolve(import.meta.dirname, "..");
const OUT = resolve(root, "src/data/products.json");

export function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

const main = (s) => (s || "").replace(/\s*\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
const list = (s) => main(s).split(",").map((x) => x.trim()).filter((x) => x && x !== "—");
const num = (s) => (s === "" || s == null || isNaN(+s) ? null : +s);
const TR = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
export const slug = (s) => main(s).toLowerCase().replace(/\(.*?\)/g, "").replace(/./g, (c) => TR[c] ?? c).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const COUNTRIES = ["Бразилия", "Колумбия", "Вьетнам", "Эфиопия", "Руанда", "Уганда", "Кения", "Перу", "Индонезия", "Гватемала"];
const PROCESS = ["Мытая", "Натуральная", "Анаэробная", "Полуанаэробная", "Вэт-халл", "Культуринг", "Декаф", "Хани"];
const PRICE = JSON.parse(readFileSync(resolve(root, "data/prices.json"), "utf8"));
const grams = (w) => (/кг/.test(w) ? parseFloat(w) * 1000 : parseFloat(w));

function product(r) {
  const name = main(r["Название"]), group = r["Ценовая группа"] || "Classic";
  const weights = list(r["Фасовки"]).sort((a, b) => grams(a) - grams(b));
  const ctext = main([r["Страна"], r["Состав смеси"], r["Состав на стикере"]].find((x) => main(x)) || r["Состав зеленого кофе"]);
  return {
    id: r["ID"], slug: slug(name), name, short: main(r["Краткое описание"]),
    about: (r["О сорте"] || "").split(/\n+/).map((p) => p.trim()).filter(Boolean),
    line: r["Линейка"] || null, type: r["Тип"] || null,
    roasts: list(r["Обжарка"]).map((s) => { const [use, level] = s.split("•").map((x) => x.trim()); return { use, level }; }),
    descriptors: list(r["Дескрипторы"]),
    processing: main(r["Обработка"]) || null,
    processes: PROCESS.filter((p) => new RegExp(p === "Анаэробная" ? "(^|[^у])Анаэробная" : p, "i").test(main(r["Обработка"]))),
    q: num(r["Оценка Q"]),
    taste: { density: num(r["Плотность"]), acidity: num(r["Кислотность"]), sweetness: num(r["Сладость"]), ferment: num(r["Фермент"]) },
    grind: list(r["Помол"]), use: list(r["Применение"]),
    composition: main(r["Состав зеленого кофе"]).split(";").map((x) => x.trim()).filter(Boolean).map((x) => {
      const [lot, share] = x.split("—").map((y) => y.trim());
      return { lot, share: share ? parseInt(share, 10) : null, decaf: /декаф/i.test(share || "") };
    }),
    countries: COUNTRIES.filter((c) => ctext.includes(c)),
    tags: list(r["Теги"]), tagNote: main(r["Комментарий к тегу"]) || null,
    created: r["Создан"] ? new Date(r["Создан"] + " UTC").toISOString().slice(0, 10) : null,
    priceGroup: group,
    weights: weights.map((w) => ({ label: w, grams: grams(w), price: PRICE.groups[group]?.[w] ?? null })),
    pricePlaceholder: PRICE.placeholder === true
  };
}

export function build() {
  const byName = new Map();
  for (const r of parseCsv(readFileSync(resolve(root, "data/products.csv"), "utf8"))) {
    if (r["На сайте"] !== "Да") continue;
    const p = product(r), prev = byName.get(p.name);
    if (!prev || JSON.stringify(p).length > JSON.stringify(prev).length) byName.set(p.name, p);
  }
  const products = [...byName.values()], seen = new Set();
  for (const p of products) { if (seen.has(p.slug)) throw new Error("two coffees with the address " + p.slug); seen.add(p.slug); }
  return { generated: "build/data.mjs", pricePlaceholder: PRICE.placeholder === true, products };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const data = build();
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(data, null, 1) + "\n");
  console.log(`src/data/products.json: ${data.products.length} coffees`);
}
