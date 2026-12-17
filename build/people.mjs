// Build src/data/people.json: deterministic placeholder customer stories from data/people.json and the taste model.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = (f) => JSON.parse(readFileSync(resolve(root, f), "utf8"));
const OUT = resolve(root, "src/data/people.json");

const ANSWERS = {
  sweet: { less: "приторно", ok: "в самый раз", more: "хотелось слаще", title: "Сладость" },
  bright: { less: "ярковато", ok: "в самый раз", more: "хотелось ярче", title: "Кислотность" },
  body: { less: "тяжеловато", ok: "в самый раз", more: "хотелось плотнее", title: "Плотность" },
  unusual: { less: "слишком необычно", ok: "в самый раз", more: "хотелось необычнее", title: "Характер" }
};
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const pick = (list, key) => list[Math.floor(hash(key) * list.length)];
const gender = (s, r) => s.replace(/\(а\)/g, /а$|я$/.test(r.name.split(" ")[0]) && !/^Никита/.test(r.name) ? "а" : "");
const FRUITY = /ягод|цитрус|апельсин|грейпфрут|цвет|чай|бергамот|малин|смородин|ежевик|земляни|яблок|маракуй|мандарин|тропик|дын|груш|виноград|косточков|цедр|шиповник|барбарис|курага/i;

export function build() {
  const model = read("src/data/taste.json"), { products } = read("src/data/products.json"), src = read("data/people.json");
  const C = new Map(model.coffees.map((c) => [c.slug, c])), P = new Map(products.map((p) => [p.slug, p])), T = src.texts;
  const reviewers = src.reviewers.map((r) => {
    const pos = C.get(r.usual)?.position ?? src.styles[r.usual]?.pos;
    if (!pos || !src.methods[r.method]) throw new Error(`people.json: invalid reviewer ${r.id}`);
    return { ...r, pos };
  });
  const fits = (r, p) => { const need = src.methods[r.method].roast; return need === "any" || p.roasts.some((x) => x.use === need || x.use === "Омни"); };

  function review(r, c, p) {
    const key = r.id + c.slug, m = src.methods[r.method], noise = (k) => (hash(key + k) - 0.5) * 0.7;
    const db = c.position.bright - r.pos.bright + (r.milk ? -0.3 : 0) + (m.group === "espresso" && !r.milk ? 0.3 : 0) + noise("b");
    const dd = c.position.body - r.pos.body + (r.milk ? 0.2 : 0) + noise("d");
    const answers = { bright: db > 0.8 ? "less" : db < -1.2 ? "more" : "ok", body: dd > 1 ? "less" : dd < -1 ? "more" : "ok" };
    const heard = p.descriptors.filter((d, i) => hash(key + "h" + i) < (r.milk && FRUITY.test(d) ? 0.35 : 0.8));
    const missed = p.descriptors.filter((d) => !heard.includes(d));
    const good = (answers.bright === "ok" && answers.body !== "less") || (answers.body === "ok" && answers.bright !== "less");
    const bits = [];
    if (hash(key + "t") >= 0.22) {
      bits.push(pick(T.method[r.method], key + "m"));
      if (r.milk) bits.push(pick(T.milk, key + "k"));
      if (heard.length) bits.push(pick(T.heard, key + "hh").replace("{d}", heard[0].toLowerCase()));
      if (missed.length && hash(key + "mm") < 0.4) bits.push(pick(T.missed, key + "ms").replace("{d}", missed[0].toLowerCase()));
      bits.push(pick(T.bright[answers.bright], key + "bb"));
      if (answers.body !== "ok" || hash(key + "bo") < 0.3) bits.push(pick(T.body[answers.body], key + "dd"));
      bits.push(pick(T.end[good ? "good" : "mixed"], key + "e"));
    }
    const date = new Date(Date.UTC(2026, 2, 1) + (1 + Math.floor(hash(key + "day") * 240)) * 864e5).toISOString().slice(0, 10);
    return {
      who: r.id, date, cups: 2 + Math.floor(hash(key + "c") * 9), method: r.method, milk: r.milk,
      reply: src.replies?.[`${c.slug}-${r.id}`] || null,
      text: bits.map((b) => gender(b[0].toUpperCase() + b.slice(1), r)).join(" ")
    };
  }

  const coffees = model.coffees.map((c) => {
    const p = P.get(c.slug), want = src.counts[c.slug] || 0;
    const near = (r) => Math.hypot(r.pos.bright - c.position.bright, (r.pos.body - c.position.body) * 0.75, (r.pos.unusual - c.position.unusual) * 0.85) + hash(c.slug + r.id) * 1.6;
    const reviews = reviewers.filter((r) => fits(r, p) && r.usual !== c.slug).sort((a, b) => near(a) - near(b)).slice(0, want).map((r) => review(r, c, p)).sort((a, b) => b.date.localeCompare(a.date));
    return { slug: c.slug, count: reviews.length, reviews };
  });
  return {
    generated: "build/people.mjs", placeholder: true, answers: ANSWERS, methods: src.methods,
    people: reviewers.map(({ id, name, pos }) => ({ id, name, pos })), coffees
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const data = build();
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(data, null, 1) + "\n");
  console.log(`src/data/people.json: ${data.coffees.reduce((s, c) => s + c.count, 0)} reviews`);
}
