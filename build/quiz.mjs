// Build src/data/quiz.json and exhaustively verify every quiz answer combination.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { familyMatrix } from "../src/scripts/taste.js";
import { result } from "../src/scripts/quiz.js";

const root = resolve(import.meta.dirname, "..");
const read = (f) => JSON.parse(readFileSync(resolve(root, f), "utf8"));
const Q = read("data/quiz.json"), C = read("src/data/choose.json"), T = read("src/data/taste.json");
const { products } = read("src/data/products.json"), FLAV = read("data/flavours.json"), SITE = read("data/site.json");
const fail = (msg) => { console.error(`build/quiz.mjs: ${msg}`); process.exit(1); };
if (/"q"\s*:|Оценка Q/.test(JSON.stringify(Q.region) + JSON.stringify(Q.alternatives))) fail("rule reads «Оценка Q»");

const P = new Map(products.map((p) => [p.slug, p])), TM = new Map(T.coffees.map((c) => [c.slug, c]));
const MOVES = ["softer", "brighter", "denser", "lighter", "unusual", "classic"];
const coffees = C.coffees.map((c) => {
  const t = TM.get(c.slug), p = P.get(c.slug), small = p.weights.find((w) => w.grams === 50);
  const next = Object.fromEntries((t.next?.moves || []).filter((m) => MOVES.includes(m.id) && !m.extra).map((m) => [m.id, m.slug]));
  const dirs = Object.fromEntries(MOVES.map((d) => [d, (t.directions[d]?.ranked || []).map((r) => r.slug)]));
  const notes = p.descriptors.map((d) => { const m = FLAV.descriptors[d]; return { d, f: !m ? [] : typeof m === "string" ? [m] : Object.keys(m) }; });
  return {
    slug: c.slug, name: c.name, i: c.i, out: c.out, decaf: c.decaf, line: c.line, short: p.short, descriptors: p.descriptors,
    milk: c.use.includes("Молочные напитки"), chips: c.chips, axes: c.axes, tastes: c.tastes, region: c.region, map: c.map,
    roasts: c.roasts, omni: !!c.omni, robusta: !!t.robusta, coded: c.coded, position: c.position, flavour: t.flavour, notes, methods: c.methods, next, dirs,
    small: small ? { label: small.label, price: small.price } : null
  };
});

const steps = Q.steps.map((s) => s.methods
  ? { id: s.id, ask: s.ask, hint: s.hint, options: [...C.methods.map((m) => ({ id: m.id, ru: m.ru, roast: m.roast })), ...s.extra] }
  : { id: s.id, ask: s.ask, hint: s.hint, options: s.options });
const anchors = Object.fromEntries(T.anchors.drinks.map((d) => [d.name, { center: d.center, spread: d.spread, flavour: d.flavour, coffees: d.coffees }]));
for (const [id, n] of Object.entries(Q.region.now)) for (const name of [n.anchor, n.milkAnchor, ...Object.values(n.methodAnchor || {})].filter(Boolean)) if (!n.start && !anchors[name]) fail(`now.${id}: missing anchor ${name}`);
for (const o of Q.steps.find((s) => s.id === "taste").options) if (!Q.region.taste[o.id]) fail(`taste.${o.id} missing rule`);

const D = {
  steps, b2b: Q.b2b, title: Q.title, lead: Q.lead, words: Q.words, rules: Q.region, alternatives: Q.alternatives, anchors,
  S: familyMatrix(FLAV.families, FLAV.similarity), map: { axes: C.map.axes }, dist: C.dist, coffees
};

const ids = (id) => steps.find((s) => s.id === id).options.map((o) => o.id), all = [];
for (const method of ids("method")) for (const milk of ids("milk")) for (const now of ids("now")) for (const taste of ids("taste")) all.push({ method, milk, now, taste });
const METHOD = new Map(C.methods.map((m) => [m.id, m])), OUTS = new Set(SITE.shop.unavailable);
function check(a, r, out) {
  const key = Object.values(a).join(".");
  if (r.picks.length !== 3 || new Set(r.picks.map((p) => p.slug)).size !== 3) fail(`${key}: bad picks`);
  const c3 = r.picks.map((p) => coffees.find((c) => c.slug === p.slug));
  for (const p of r.picks) {
    const pr = P.get(p.slug), m = METHOD.get(a.method), t = TM.get(p.slug);
    if (out.has(p.slug) || t.decaf || /декаф|decaf/i.test(pr.name)) fail(`${key}: invalid pick ${p.slug}`);
    if (m && m.roast !== "any" && !coffees.find((c) => c.slug === p.slug).omni && !pr.roasts.some((x) => x.use === m.roast)) fail(`${key}: wrong roast ${p.slug}`);
    if (p.set && ((p.set.roast && !pr.roasts.some((x) => x.use === p.set.roast)) || !pr.grind.includes(p.set.grind))) fail(`${key}: bad set ${p.slug}`);
    if ([...p.why, p.taste, p.but || "x", p.set?.text || "x"].some((w) => !w || /undefined|null|NaN/.test(w))) fail(`${key}: broken word ${p.slug}`);
  }
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (D.dist[c3[i].i][c3[j].i] < 0.4) fail(`${key}: near twins`);
  if (r.mode === "spread" && new Set(r.picks.map((p) => p.label)).size !== 3) fail(`${key}: duplicate spread label`);
  if (!r.catalogue.params.every(([k, v]) => k === "method" ? c3[0].methods[v].ok : k === "chip" ? c3[0].chips.includes(v) : c3[0].axes[k] === v)) fail(`${key}: catalogue misses first`);
  if (/кислинк|мягче, чем|классичнее|необычнее/.test(r.picks[0].but || "") && /выбрали|хотите/.test(r.summary[0])) fail(`${key}: summary contradicts first`);
}
const seen = new Map();
for (const a of all) {
  const r = result(a, D); check(a, r, OUTS);
  for (const p of r.picks) seen.set(p.slug, (seen.get(p.slug) || 0) + 1);
}
const top = [...seen].sort((x, y) => y[1] - x[1])[0][0];
const D2 = { ...D, coffees: coffees.map((c) => (c.slug === top ? { ...c, out: true } : c)) };
for (const a of all) check(a, result(a, D2), new Set([...OUTS, top]));

writeFileSync(resolve(root, "src/data/quiz.json"), JSON.stringify({ generated: "build/quiz.mjs", ...D }) + "\n");
console.log(`src/data/quiz.json: ${all.length} answer sets checked`);
