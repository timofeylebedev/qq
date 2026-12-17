// Build src/data/feedback.json and exhaustively verify every coffee x method x milk x answer combination.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { replay, baseRegion, nextOf, tasteName } from "../src/scripts/feedback.js";

const root = resolve(import.meta.dirname, "..");
const read = (f) => JSON.parse(readFileSync(resolve(root, f), "utf8"));
const R = read("data/feedback.json"), Q = read("src/data/quiz.json"), C = read("src/data/choose.json"), T = read("src/data/taste.json");
const { products } = read("src/data/products.json"), SITE = read("data/site.json");
const fail = (msg) => { console.error(`build/feedback.mjs: ${msg}`); process.exit(1); };
if (/Оценка Q|"q"\s*:/.test(JSON.stringify(R))) fail("rule reads «Оценка Q»");

const TM = new Map(T.coffees.map((c) => [c.slug, c])), strip = ({ $about, ...o }) => o;
const F = {
  generated: "build/feedback.mjs",
  rules: Object.fromEntries(["ask", "axes", "issues", "methodFromGrind", "methodFromRoast", "weights", "show", "next"].map((k) => [k, strip(R[k])])),
  words: R.words, methods: Object.fromEntries(C.methods.map((m) => [m.id, { ru: m.ru, short: m.short, roast: m.roast }])),
  axes: C.map.axes, S: Q.S, dist: Q.dist,
  quizWords: Object.fromEntries(["acidity", "body", "unusual", "regions", "robusta", "roast", "grind"].map((k) => [k, Q.words[k]])),
  limits: Object.fromEntries(["bright", "body", "unusual"].map((k) => [k, [Math.min(...Q.coffees.map((c) => c.position[k])), Math.max(...Q.coffees.map((c) => c.position[k]))].map((x) => +x.toFixed(3))])),
  coffees: Q.coffees.map(({ slug, name, i, out, decaf, milk, region, map, roasts, omni, robusta, coded, position, flavour, descriptors, methods, next, dirs }) =>
    ({ slug, name, i, out, decaf, milk, region, map, roasts, omni, robusta, coded, position, flavour, descriptors, methods, next, dirs }))
};
for (const k of ["bright", "body", "unusual"]) if (!R.axes[k]) fail(`axes.${k} missing`);
for (const [k, x] of Object.entries(F.rules.issues)) if (!x.label || !x.reply) fail(`issues.${k} incomplete`);

const P = new Map(products.map((p) => [p.slug, p])), OUT = new Set(SITE.shop.unavailable);
const METHOD = new Map(C.methods.map((m) => [m.id, m])), by = new Map(F.coffees.map((c) => [c.slug, c]));
const VALS = ["less", "ok", "more"], combos = [], CODED = { bright: "acidity", body: "density", unusual: "ferment" };
const DIR_K = { softer: ["bright", -1], brighter: ["bright", 1], lighter: ["body", -1], denser: ["body", 1], classic: ["unusual", -1], unusual: ["unusual", 1] };
for (const bright of VALS) for (const body of VALS) for (const unusual of [...VALS, undefined]) combos.push({ bright, body, unusual });

let runs = 0;
function checkNext(key, n, L, a, method, tasted) {
  if (!n.picks.length && n.mode !== "edge") fail(`${key}: nothing offered`);
  if (new Set(n.picks.map((p) => p.slug)).size !== n.picks.length) fail(`${key}: duplicate coffee`);
  const Lc = TM.get(L.slug).coded, want = Object.entries({ bright: a.bright, body: a.body, unusual: a.unusual }).filter(([, v]) => v === "less" || v === "more");
  for (const p of n.picks) {
    const pr = P.get(p.slug), t = TM.get(p.slug), m = METHOD.get(method);
    if (OUT.has(p.slug) || t.decaf || /декаф|decaf/i.test(pr.name)) fail(`${key}: invalid pick ${p.slug}`);
    if (m && m.roast !== "any" && !by.get(p.slug).omni && !pr.roasts.some((x) => x.use === m.roast)) fail(`${key}: wrong roast ${p.slug}`);
    if (!["again", "fit", "method"].includes(p.role) && tasted.has(p.slug)) fail(`${key}: repeats ${p.slug}`);
    if (p.role === "again" && p.slug !== L.slug) fail(`${key}: wrong again ${p.slug}`);
    if ([p.label, p.text].some((w) => !w || /undefined|null|NaN|\{/.test(w))) fail(`${key}: broken word ${p.slug}`);
    if (p.role === "move") for (const d of p.dirs) {
      const [k, s] = DIR_K[d], diff = (t.coded[CODED[k]] - Lc[CODED[k]]) * s;
      if (diff < 0 || (diff === 0 && k !== "unusual")) fail(`${key}: ${p.slug} wrong direction ${d}`);
    }
    if (p.role !== "again") for (const [k, v] of want) if ((t.coded[CODED[k]] - Lc[CODED[k]]) * (v === "less" ? -1 : 1) < -0.5) fail(`${key}: ${p.slug} against ${k}`);
    if (!["again", "method"].includes(p.role)) for (const k of ["bright", "body", "unusual"]) {
      if (want.some(([w]) => w === k)) continue;
      const d = t.coded[CODED[k]] - Lc[CODED[k]];
      if ((k !== "unusual" && Math.abs(d) > 1.5) || (k === "unusual" && Math.abs(d) >= 2)) fail(`${key}: ${p.slug} jumps ${d} on ${k}`);
    }
  }
  if (!n.lead || /undefined|null|NaN|\{/.test(n.lead)) fail(`${key}: broken lead`);
  if (n.picks.some((p) => p.role === "method") && L.methods[method]?.ok) fail(`${key}: spurious method fallback`);
  if (/Возьмите его снова/.test(n.lead) && !n.picks.some((p) => p.role === "again")) fail(`${key}: missing again card`);
  if (n.mode === "edge" && n.edge === "most") {
    const [k, s] = DIR_K[n.dirs[0]];
    if (F.coffees.some((c) => !c.out && !c.decaf && c !== L && (TM.get(c.slug).coded[CODED[k]] - Lc[CODED[k]]) * s > 0.5)) fail(`${key}: false edge-most`);
  }
}

const today = "2026-08-20T10:00";
for (const L of F.coffees) {
  if (L.decaf || L.out) continue;
  for (const method of C.methods.map((m) => m.id)) for (const milk of [false, true]) for (const ans of combos) {
    if ((L.position.unusual < R.axes.unusual.askFrom) === !!ans.unusual) continue;
    const a = { order: "o1", slug: L.slug, at: today, roast: L.methods[method]?.ok ? L.methods[method].roast : L.roasts[0], method, milk, ...ans };
    const base = baseRegion({ first: [L.slug] }, F), st = replay(base, [a], F);
    const key = `${L.slug}.${method}.${milk ? "m" : "b"}.${ans.bright}/${ans.body}/${ans.unusual ?? "-"}`;
    for (const k of ["bright", "body", "unusual"]) {
      const d = st.region.center[k] - base.region.center[k];
      if ((ans[k] === "less" && d > 1e-9) || (ans[k] === "more" && d < -1e-9) || (!ans[k] && Math.abs(d) > 1e-9)) fail(`${key}: bad shift ${k}`);
    }
    checkNext(key, nextOf(st, F, { method, milk, bought: [L.slug] }), L, a, method, new Set([L.slug]));
    runs++;
  }
}
for (const L of F.coffees.filter((c) => !c.out && !c.decaf)) for (const issue of Object.keys(R.issues)) {
  const base = baseRegion({ first: [L.slug] }, F), st = replay(base, [{ order: "o1", slug: L.slug, at: today, roast: L.roasts[0], method: C.methods[0].id, issue, bright: "less", body: "more" }], F);
  if (JSON.stringify(st.region) !== JSON.stringify(base.region) || st.n) fail(`${L.slug}: issue moved visitor`);
}
const flt = F.coffees.find((c) => !c.out && c.roasts.length === 1 && c.roasts[0] === "Фильтр" && !c.omni);
if (flt) {
  const base = baseRegion({ first: [flt.slug] }, F);
  const full = replay(base, [{ order: "o", slug: flt.slug, at: today, roast: "Фильтр", method: "pourover", bright: "less", body: "ok" }], F);
  const half = replay(base, [{ order: "o", slug: flt.slug, at: today, roast: "Фильтр", method: "espresso", bright: "less", body: "ok" }], F);
  if (!(Math.abs((base.region.center.bright - half.region.center.bright) - (base.region.center.bright - full.region.center.bright) * R.weights.wrongRoast) < 0.01)) fail("wrongRoast weight");
}
const seq = ["kolumbiya-antiokiya", "efiopiya-bekele", "q-finch"].filter((s) => by.has(s));
const ans = seq.map((slug, i) => ({ order: `o${i}`, slug, at: `2026-08-0${i + 1}`, roast: by.get(slug).roasts[0], method: by.get(slug).roasts[0] === "Фильтр" ? "pourover" : "espresso", bright: "ok", body: "ok" }));
if (!tasteName(replay(baseRegion({ first: [seq[0]] }, F), ans, F), F).named || tasteName(replay(baseRegion({ first: [seq[0]] }, F), ans.slice(0, 2), F), F).named) fail("tasteName threshold");

writeFileSync(resolve(root, "src/data/feedback.json"), JSON.stringify(F));
console.log(`src/data/feedback.json: ${F.coffees.length} coffees, ${runs} answers checked`);
