// Build src/data/people.json: deterministic placeholder customer stories from data/people.json and the taste model.
import { isMain, readJson, writeJsonIfChanged } from "./lib.mjs";

const OUT_PATH = "src/data/people.json";

const ANSWERS = {
  sweet: { less: "приторно", ok: "в самый раз", more: "хотелось слаще", title: "Сладость" },
  bright: { less: "ярковато", ok: "в самый раз", more: "хотелось ярче", title: "Кислотность" },
  body: { less: "тяжеловато", ok: "в самый раз", more: "хотелось плотнее", title: "Плотность" },
  unusual: { less: "слишком необычно", ok: "в самый раз", more: "хотелось необычнее", title: "Характер" }
};

const MALE_A_NAMES = /^(Никита|Илья|Данила|Савва|Кузьма|Фома|Лука)\b/;
const FRUITY =
  /ягод|цитрус|апельсин|грейпфрут|цвет|чай|бергамот|малин|смородин|ежевик|земляни|яблок|маракуй|мандарин|тропик|дын|груш|виноград|косточков|цедр|шиповник|барбарис|курага/i;

function hash01(seed) {
  let h = 2166136261;
  for (const ch of seed) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

const pick = (list, key) => list[Math.floor(hash01(key) * list.length)];

function applyGender(text, reviewer) {
  const firstName = reviewer.name.split(" ")[0];
  const feminine = /[ая]$/.test(firstName) && !MALE_A_NAMES.test(firstName);
  return text.replace(/\(а\)/g, feminine ? "а" : "");
}

/** Build deterministic placeholder impressions for all coffees. */
export function build({
  taste = readJson("src/data/taste.json"),
  products = readJson("src/data/products.json").products,
  source = readJson("data/people.json")
} = {}) {
  const tasteBySlug = new Map(taste.coffees.map((c) => [c.slug, c]));
  const productBySlug = new Map(products.map((p) => [p.slug, p]));
  const texts = source.texts;

  const reviewers = source.reviewers.map((reviewer) => {
    const pos = tasteBySlug.get(reviewer.usual)?.position ?? source.styles[reviewer.usual]?.pos;
    if (!pos || !source.methods[reviewer.method]) {
      throw new Error(`people.json: invalid reviewer "${reviewer.id}"`);
    }
    return { ...reviewer, pos };
  });

  const fitsRoast = (reviewer, product) => {
    const need = source.methods[reviewer.method].roast;
    return need === "any" || product.roasts.some((r) => r.use === need || r.use === "Омни");
  };

  function makeReview(reviewer, coffee, product) {
    const key = reviewer.id + coffee.slug;
    const method = source.methods[reviewer.method];
    const noise = (salt) => (hash01(key + salt) - 0.5) * 0.7;

    const deltaBright =
      coffee.position.bright -
      reviewer.pos.bright +
      (reviewer.milk ? -0.3 : 0) +
      (method.group === "espresso" && !reviewer.milk ? 0.3 : 0) +
      noise("b");
    const deltaBody = coffee.position.body - reviewer.pos.body + (reviewer.milk ? 0.2 : 0) + noise("d");

    const answers = {
      bright: deltaBright > 0.8 ? "less" : deltaBright < -1.2 ? "more" : "ok",
      body: deltaBody > 1 ? "less" : deltaBody < -1 ? "more" : "ok"
    };

    const heard = product.descriptors.filter(
      (desc, idx) => hash01(key + "h" + idx) < (reviewer.milk && FRUITY.test(desc) ? 0.35 : 0.8)
    );
    const missed = product.descriptors.filter((desc) => !heard.includes(desc));
    const positive =
      (answers.bright === "ok" && answers.body !== "less") ||
      (answers.body === "ok" && answers.bright !== "less");

    const parts = [];
    if (hash01(key + "t") >= 0.22) {
      parts.push(pick(texts.method[reviewer.method], key + "m"));
      if (reviewer.milk) parts.push(pick(texts.milk, key + "k"));
      if (heard.length) parts.push(pick(texts.heard, key + "hh").replace("{d}", heard[0].toLowerCase()));
      if (missed.length && hash01(key + "mm") < 0.4) {
        parts.push(pick(texts.missed, key + "ms").replace("{d}", missed[0].toLowerCase()));
      }
      parts.push(pick(texts.bright[answers.bright], key + "bb"));
      if (answers.body !== "ok" || hash01(key + "bo") < 0.3) {
        parts.push(pick(texts.body[answers.body], key + "dd"));
      }
      parts.push(pick(texts.end[positive ? "good" : "mixed"], key + "e"));
    }

    const dayOffset = 1 + Math.floor(hash01(key + "day") * 240);
    const date = new Date(Date.UTC(2026, 2, 1) + dayOffset * 864e5).toISOString().slice(0, 10);

    return {
      who: reviewer.id,
      date,
      cups: 2 + Math.floor(hash01(key + "c") * 9),
      method: reviewer.method,
      milk: reviewer.milk,
      reply: source.replies?.[`${coffee.slug}-${reviewer.id}`] || null,
      text: parts.map((bit) => applyGender(bit[0].toUpperCase() + bit.slice(1), reviewer)).join(" ")
    };
  }

  const coffees = taste.coffees.map((coffee) => {
    const product = productBySlug.get(coffee.slug);
    if (!product) throw new Error(`build/people.mjs: product missing for slug "${coffee.slug}"`);
    const wantCount = source.counts[coffee.slug] || 0;
    const distanceScore = (reviewer) =>
      Math.hypot(
        reviewer.pos.bright - coffee.position.bright,
        (reviewer.pos.body - coffee.position.body) * 0.75,
        (reviewer.pos.unusual - coffee.position.unusual) * 0.85
      ) +
      hash01(coffee.slug + reviewer.id) * 1.6;

    const reviews = reviewers
      .filter((r) => fitsRoast(r, product) && r.usual !== coffee.slug)
      .sort((a, b) => distanceScore(a) - distanceScore(b))
      .slice(0, wantCount)
      .map((r) => makeReview(r, coffee, product))
      .sort((a, b) => b.date.localeCompare(a.date));

    return { slug: coffee.slug, count: reviews.length, reviews };
  });

  return {
    generated: "build/people.mjs",
    placeholder: true,
    answers: ANSWERS,
    methods: source.methods,
    people: reviewers.map(({ id, name, pos }) => ({ id, name, pos })),
    coffees
  };
}

if (isMain(import.meta.url)) {
  const data = build();
  writeJsonIfChanged(OUT_PATH, data);
  const total = data.coffees.reduce((sum, c) => sum + c.count, 0);
  console.log(`src/data/people.json: ${total} reviews`);
}
