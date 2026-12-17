// Build src/data/choose.json: methods, chips, taste groups, map coordinates, and pairwise distances.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { methodFit, meets, layout, clearance } from "../src/scripts/choose.js";
import { familyMatrix, distance } from "../src/scripts/taste.js";
import { parseCsv } from "./data.mjs";

const root = resolve(import.meta.dirname, "..");
const read = (f) => JSON.parse(readFileSync(resolve(root, f), "utf8"));
const CFG = read("data/choose.json"), { products } = read("src/data/products.json"), model = read("src/data/taste.json");
const OUT = new Set(read("data/site.json").shop.unavailable), T = new Map(model.coffees.map((c) => [c.slug, c]));
const FLAV = read("data/flavours.json"), S = familyMatrix(FLAV.families, FLAV.similarity);
const OMNI = new Set(parseCsv(readFileSync(resolve(root, "data/products.csv"), "utf8"))
  .filter((r) => r["На сайте"] === "Да" && /Омни/.test(r["Обжарка в прайсе"] || "")).map((r) => r["Название"].replace(/\s*\[.*$/, "").trim()));
const fail = (msg) => { console.error(`build/choose.mjs: ${msg}`); process.exit(1); };
if (/"q"\s*:|Оценка Q/.test(JSON.stringify(CFG.chips))) fail("chip reads «Оценка Q»");

const coffees = products.map((p) => {
  const t = T.get(p.slug); if (!t) fail(`${p.slug} not in taste model`);
  return {
    slug: p.slug, name: p.name, line: p.line, type: p.type, decaf: !!t.decaf, out: OUT.has(p.slug), omni: OMNI.has(p.name),
    countries: p.countries, processes: p.processes, roasts: p.roasts.map((r) => r.use), grind: p.grind,
    use: p.use.filter((u) => u !== "Вторая кофемолка"), coded: p.taste,
    position: { bright: t.position.bright, body: t.position.body, unusual: t.position.unusual }, flavour: t.flavour
  };
});

const ROASTS = new Set(coffees.flatMap((c) => c.roasts)), GRINDS = new Set(coffees.flatMap((c) => c.grind));
for (const m of CFG.methods) {
  if (m.roast !== "any" && !ROASTS.has(m.roast)) fail(`method ${m.id}: unknown roast ${m.roast}`);
  if (m.roast === "any" && !ROASTS.has(m.prefer)) fail(`method ${m.id}: unknown prefer ${m.prefer}`);
  if (!GRINDS.has(m.grind)) fail(`method ${m.id}: unknown grind ${m.grind}`);
}

for (const c of coffees) {
  c.methods = Object.fromEntries(CFG.methods.map((m) => [m.id, methodFit(c, m)]));
  c.chips = CFG.chips.filter((k) => meets(c, k.when)).map((k) => k.id);
  c.axes = Object.fromEntries(CFG.axes.list.map((a) => [a.id, meets(c, a.low.when) ? "low" : meets(c, a.high.when) ? "high" : ""]));
  const lv = CFG.acidity.filter((l) => (l.min == null || c.coded.acidity >= l.min) && (l.max == null || c.coded.acidity <= l.max)).map((l) => l.id);
  if (lv.length !== 1) fail(`${c.slug}: acidity in ${lv.length} levels`);
  c.acid = lv[0];
  c.tastes = CFG.flavours.groups.filter((g) => g.families.reduce((s, f) => s + (c.flavour[f] || 0), 0) >= CFG.flavours.share - 1e-9).map((g) => g.id);
}

const BOX = { x0: 0.5, x1: 5.1, y0: 1.4, y1: 5.6 }, SHAPE = { aspect: 1.1, r: 0.042 };
const BODY = [["dense", (d) => d >= 4], ["mid", (d) => d > 2 && d < 4], ["light", (d) => d <= 2]], ACID = CFG.acidity.map((a) => a.id);
const L = layout(coffees.map((c) => ({ id: c.slug, x: c.position.bright, y: c.position.body })), { ...BOX, ...SHAPE });
const gap = clearance(L, SHAPE);
if (gap < 0.98) fail(`taste map dots overlap (gap ${gap.toFixed(2)})`);
for (const p of L) { const c = coffees.find((x) => x.slug === p.id); c.map = { u: p.u, v: p.v }; c.region = `${c.acid}-${BODY.find(([, t]) => t(c.coded.density))[0]}`; }

const cuts = (pos, band, order) => {
  const span = order.map((id) => { const xs = coffees.filter((c) => band(c) === id).map(pos); return xs.length ? [Math.min(...xs), Math.max(...xs)] : null; });
  const out = [0];
  for (let i = 0; i < order.length - 1; i++) {
    const a = span[i], b = span[i + 1];
    if (a && b && a[1] >= b[0]) fail(`taste map bands ${order[i]} and ${order[i + 1]} overlap`);
    out.push(+(a && b ? (a[1] + b[0]) / 2 : (i + 1) / order.length).toFixed(4));
  }
  return [...out, 1];
};
const map = {
  axes: { x: { from: "acidity", ru: ["Мягче", "Ярче"], min: BOX.x0, max: BOX.x1 }, y: { from: "density", ru: ["Легче", "Плотнее"], min: BOX.y0, max: BOX.y1 } },
  ...SHAPE, gap: +gap.toFixed(2),
  cols: cuts((c) => c.map.u, (c) => c.acid, ACID), colIds: ACID,
  rows: cuts((c) => c.map.v, (c) => c.region.split("-")[1], BODY.map(([id]) => id)), rowIds: BODY.map(([id]) => id)
};
for (const c of coffees) {
  const [a, b] = c.region.split("-"), i = map.colIds.indexOf(a), j = map.rowIds.indexOf(b);
  if (c.map.u < map.cols[i] || c.map.u > map.cols[i + 1] || c.map.v < map.rows[j] || c.map.v > map.rows[j + 1]) fail(`${c.slug} outside region ${c.region}`);
}

const pos = (slug) => { const t = T.get(slug); return { ...t.position, flavour: t.flavour, process: t.process }; };
const dist = coffees.map((a) => coffees.map((b) => +distance(pos(a.slug), pos(b.slug), S).toFixed(2)));
coffees.forEach((c, i) => { c.i = i; delete c.flavour; });

const live = coffees.filter((c) => !c.out);
for (const m of CFG.methods) if (live.filter((c) => c.methods[m.id].ok).length < 3) fail(`method ${m.id} < 3 coffees`);
for (const k of CFG.chips) if (!live.some((c) => c.chips.includes(k.id))) fail(`chip ${k.id} finds nothing`);
for (const a of CFG.axes.list) for (const s of ["low", "high"]) if (live.filter((c) => c.axes[a.id] === s).length < 3) fail(`${a[s].ru} < 3 coffees`);
for (const g of CFG.flavours.groups) if (live.filter((c) => c.tastes.includes(g.id)).length < 2) fail(`taste group ${g.id} < 2 coffees`);
for (const c of coffees) if (!c.tastes.length && products.find((p) => p.slug === c.slug).descriptors.length) fail(`${c.slug} in no taste group`);

const out = {
  generated: "build/choose.mjs", methods: CFG.methods.map(({ survey, ...m }) => m),
  chips: CFG.chips.map(({ id, ru, why }) => ({ id, ru, why })), axes: CFG.axes.list,
  acidity: CFG.acidity.map(({ id, ru, hint }) => ({ id, ru, hint })),
  tastes: CFG.flavours.groups.map(({ id, ru }) => ({ id, ru })), map, coffees, dist
};
writeFileSync(resolve(root, "src/data/choose.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`src/data/choose.json: ${coffees.length} coffees, ${CFG.methods.length} methods, ${CFG.chips.length} chips`);
