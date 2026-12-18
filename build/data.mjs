// Build src/data/products.json from data/products.csv and data/prices.json.
import { cleanCopy, isMain, PROCESS_PATTERNS, readJson, readText, stripNotes, writeJsonIfChanged } from "./lib.mjs";

const OUT_PATH = "src/data/products.json";

const TRANSLIT = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
  х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya"
};

const COUNTRIES = [
  "Бразилия", "Колумбия", "Вьетнам", "Эфиопия", "Руанда",
  "Уганда", "Кения", "Перу", "Индонезия", "Гватемала"
];

/** Parse RFC-4180 CSV text (supporting quoted commas/newlines, CRLF, and UTF-8 BOM). */
export function parseCsv(rawText) {
  const text = String(rawText || "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((c) => c.trim()));
  if (!nonEmpty.length) return [];
  const [header, ...body] = nonEmpty;
  const keys = header.map((h) => h.trim());
  return body.map((r) => Object.fromEntries(keys.map((key, idx) => [key, (r[idx] ?? "").trim()])));
}

/** Transliterate a Russian coffee title into a stable URL slug. */
export function slug(value) {
  return stripNotes(value)
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/./g, (ch) => TRANSLIT[ch] ?? ch)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Parse a Russian weight label (e.g. "200 г", "0,5 кг", "1 кг") into grams. */
export function parseGrams(label) {
  const num = parseFloat(String(label || "").replace(",", "."));
  if (!Number.isFinite(num)) return NaN;
  return /кг/i.test(label) ? num * 1000 : num;
}

const parseList = (value) =>
  stripNotes(value)
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item && item !== "—");

const parseNumber = (value) => (value === "" || value == null || Number.isNaN(Number(value)) ? null : Number(value));

function mapProduct(row, prices) {
  const name = stripNotes(row["Название"]);
  const group = row["Ценовая группа"] || "Classic";
  const weightLabels = parseList(row["Фасовки"]).sort((a, b) => parseGrams(a) - parseGrams(b));
  const countrySource = stripNotes(
    [row["Страна"], row["Состав смеси"], row["Состав на стикере"]].find((v) => stripNotes(v)) ||
      row["Состав зеленого кофе"]
  );
  const processingText = stripNotes(row["Обработка"]);

  const processes = PROCESS_PATTERNS.filter((entry) => entry.label && entry.re.test(processingText)).map(
    (entry) => entry.label
  );

  const composition = stripNotes(row["Состав зеленого кофе"])
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [lot, shareRaw] = part.split("—").map((s) => s.trim());
      return {
        lot,
        share: shareRaw ? parseInt(shareRaw, 10) : null,
        decaf: /декаф/i.test(shareRaw || "")
      };
    });

  return {
    id: row["ID"],
    slug: slug(name),
    name,
    short: cleanCopy(row["Краткое описание"]),
    about: (row["О сорте"] || "")
      .split(/\n+/)
      .map((para) => cleanCopy(para))
      .filter(Boolean),
    line: row["Линейка"] || null,
    type: row["Тип"] || null,
    omni: /Омни/i.test(row["Обжарка в прайсе"] || ""),
    roasts: parseList(row["Обжарка"]).map((entry) => {
      const [use, level] = entry.split("•").map((s) => s.trim());
      return { use, level };
    }),
    descriptors: parseList(row["Дескрипторы"]),
    processing: processingText || null,
    processes,
    q: parseNumber(row["Оценка Q"]),
    taste: {
      density: parseNumber(row["Плотность"]),
      acidity: parseNumber(row["Кислотность"]),
      sweetness: parseNumber(row["Сладость"]),
      ferment: parseNumber(row["Фермент"])
    },
    grind: parseList(row["Помол"]),
    use: parseList(row["Применение"]),
    composition,
    countries: COUNTRIES.filter((country) => countrySource.includes(country)),
    tags: parseList(row["Теги"]),
    tagNote: stripNotes(row["Комментарий к тегу"]) || null,
    created: row["Создан"] ? new Date(row["Создан"] + " UTC").toISOString().slice(0, 10) : null,
    priceGroup: group,
    weights: weightLabels.map((label) => ({
      label,
      grams: parseGrams(label),
      price: prices.groups[group]?.[label] ?? null
    })),
    pricePlaceholder: prices.placeholder === true
  };
}

/** Build the structured product catalog from CSV rows and pricing data. */
export function build({ rows = parseCsv(readText("data/products.csv")), prices = readJson("data/prices.json") } = {}) {
  const byName = new Map();
  for (const row of rows) {
    if (row["На сайте"] !== "Да") continue;
    const item = mapProduct(row, prices);
    const prev = byName.get(item.name);
    if (!prev || JSON.stringify(item).length > JSON.stringify(prev).length) {
      byName.set(item.name, item);
    }
  }

  const products = [...byName.values()];
  const seenSlugs = new Set();
  for (const item of products) {
    if (seenSlugs.has(item.slug)) {
      throw new Error(`build/data.mjs: duplicate product slug "${item.slug}"`);
    }
    seenSlugs.add(item.slug);
  }

  return {
    generated: "build/data.mjs",
    pricePlaceholder: prices.placeholder === true,
    products
  };
}

if (isMain(import.meta.url)) {
  const data = build();
  writeJsonIfChanged(OUT_PATH, data);
  console.log(`src/data/products.json: ${data.products.length} coffees`);
}
