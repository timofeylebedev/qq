// Build src/data/taste.json: coffee taste positions, directions, "what to take next", and drink anchors.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { parseCsv, build as buildProducts } from "./data.mjs";
import { WEIGHTS, AXES, familyMatrix, distance } from "../src/scripts/taste.js";
import { cap, and } from "../src/scripts/util.js";

const root = resolve(import.meta.dirname, ".."), read = (f) => readFileSync(resolve(root, f), "utf8");
const FLAV = JSON.parse(read("data/flavours.json")), FAM = new Map(FLAV.families.map((f) => [f.id, f]));
const S = familyMatrix(FLAV.families, FLAV.similarity), OUT = new Set(JSON.parse(read("data/site.json")).shop.unavailable);

export const RULES = { step: 0.45, overshoot: 0.4, far: 1.6, neighbours: 5, milkBonus: 0.25, lift: 0.2, unusualLift: { experimental: 0.3, wetHull: 0.2, excelsa: 0.2, robusta: -0.1, families: 0.1 }, swap: 0.3, unusualFrom: 2, softerBody: 1, softerWild: 0.5, roastGap: 0.35 };
export const DIRECTIONS = [
  { id: "brighter", axis: "bright", sign: 1, ru: "Ярче" }, { id: "softer", axis: "bright", sign: -1, ru: "Мягче" },
  { id: "denser", axis: "body", sign: 1, ru: "Плотнее" }, { id: "lighter", axis: "body", sign: -1, ru: "Легче" },
  { id: "unusual", axis: "unusual", sign: 1, ru: "Необычнее" }, { id: "classic", axis: "unusual", sign: -1, ru: "Классичнее" }
];
const AXIS = { bright: ["acidity", "кислотность"], body: ["density", "плотность"], unusual: ["ferment", "фермент"], sweet: ["sweetness", "сладость"] };
const PROC = [["semi-anaerobic", /полуанаэроб/i], ["anaerobic", /(^|[^у])анаэроб/i], ["culturing", /культуринг|ко-?фермент|culturing/i], ["natural", /натурал/i], ["washed", /мыт/i], ["honey", /хани|honey|pulped/i], ["wet-hull", /вэт-халл|wet-?hull|гилинг/i], ["decaf", /декаф/i], ["ice", /\bice\b/i]];
const EXP = new Set(["semi-anaerobic", "anaerobic", "culturing"]);
const PROC_RU = { natural: "натуральная", washed: "мытая", honey: "хани", "semi-anaerobic": "полуанаэробная", anaerobic: "анаэробная", culturing: "культуринг", "wet-hull": "вэт-халл", decaf: "декаф", ice: "ice" };

const strip = (s) => (s || "").replace(/\s*\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
const procCodes = (s) => PROC.filter(([, re]) => re.test(strip(s))).map(([c]) => c);
const normName = (s) => strip(s).toLowerCase().replace(/ё/g, "е").replace(/[-–—.,()«»"'/]+/g, " ").replace(/\s+/g, " ").trim();
const lotsOf = (s) => strip(s).split(";").map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.lastIndexOf("—"), sh = i < 0 ? "" : x.slice(i + 1); return { lot: normName(i < 0 ? x : x.slice(0, i)), share: parseInt(sh, 10) || 100, decaf: /декаф|decaf/i.test(sh) }; });
const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); return d[a.length][b.length]; };
const sameGreen = (x, y) => { const A = lotsOf(x).sort((p, q) => p.lot.localeCompare(q.lot)), B = lotsOf(y).sort((p, q) => p.lot.localeCompare(q.lot)); return A.length > 0 && A.length === B.length && A.every((a, i) => a.share === B[i].share && lev(a.lot, B[i].lot) <= 2); };
const namePrefix = (a, b) => { const x = normName(a), y = normName(b); return x !== y && (x.startsWith(y + " ") || y.startsWith(x + " ")); };
const num = (x) => String(+(+x).toFixed(1)).replace(".", ",");
const processOf = (cs) => cs.includes("wet-hull") ? { wethull: 1 } : cs.includes("honey") || cs.includes("culturing") ? { washed: 0.5, natural: 0.5 } : cs.includes("natural") ? { natural: 1 } : cs.includes("washed") ? { washed: 1 } : null;
const lean = (prof, key) => Object.entries(prof).reduce((s, [f, w]) => s + w * FAM.get(f)[key], 0);
const unmapped = new Set();

function flavourOf(descriptors) {
  const prof = {};
  for (const d of descriptors) {
    const m = FLAV.descriptors[d];
    if (!m) { unmapped.add(d); continue; }
    for (const [f, w] of Object.entries(typeof m === "string" ? { [m]: 1 } : m)) {
      if (!FAM.has(f)) throw new Error(`flavours.json: «${d}» → unknown family ${f}`);
      prof[f] = (prof[f] || 0) + w;
    }
  }
  const sum = Object.values(prof).reduce((s, x) => s + x, 0);
  for (const f in prof) prof[f] = +(prof[f] / sum).toFixed(3);
  return prof;
}

function position(p, row, lotProcess) {
  for (const k of ["acidity", "density", "sweetness", "ferment"]) if (p.taste[k] == null) throw new Error(`taste: ${p.name} has no ${k}`);
  const flavour = flavourOf(p.descriptors), codes = procCodes(row["Обработка"]), text = `${p.short} ${p.about.join(" ")}`;
  const robusta = p.composition.some((c) => /робуст/i.test(c.lot)), excelsa = /эксцельс|excelsa/i.test(text), L = RULES.unusualLift;
  const lifts = {
    bright: +(RULES.lift * lean(flavour, "bright")).toFixed(3),
    unusual: +((codes.some((c) => EXP.has(c)) ? L.experimental : 0) + (codes.includes("wet-hull") ? L.wetHull : 0) + (excelsa ? L.excelsa : 0) + (robusta ? L.robusta : 0) + L.families * lean(flavour, "unusual")).toFixed(3)
  };
  let process = processOf(codes);
  if (p.type === "Смесь") {
    const out = {}; let known = 0;
    for (const c of p.composition) { const q = lotProcess.get(c.lot.toLowerCase()); if (!q) continue; for (const [k, w] of Object.entries(q)) out[k] = (out[k] || 0) + w * c.share; known += c.share; }
    process = known ? Object.fromEntries(Object.entries(out).map(([k, v]) => [k, +(v / known).toFixed(3)])) : null;
  }
  const decaf = codes.includes("decaf") || /декаф|decaf|лоукаф|lowcaf/i.test(p.name) || p.composition.reduce((s, c) => s + (c.decaf ? c.share || 0 : 0), 0) >= 50;
  return { bright: +(p.taste.acidity + lifts.bright).toFixed(3), body: p.taste.density, unusual: +(p.taste.ferment + lifts.unusual).toFixed(3), sweet: p.taste.sweetness, flavour, lifts, codes, process, robusta, excelsa, decaf };
}

export function model() {
  const rows = parseCsv(read("data/products.csv")), { products } = buildProducts(), lotProcess = new Map();
  for (const r of rows) {
    const comp = strip(r["Состав зеленого кофе"]).split(";").map((x) => x.trim()).filter(Boolean), q = processOf(procCodes(r["Обработка"]));
    if (comp.length === 1 && q && !lotProcess.has(comp[0].split("—")[0].trim().toLowerCase())) lotProcess.set(comp[0].split("—")[0].trim().toLowerCase(), q);
  }
  const coffees = products.map((p) => {
    const row = rows.find((r) => r["ID"] === p.id), green = row["Состав зеленого кофе"];
    return {
      id: p.id, slug: p.slug, name: p.name, short: p.short, line: p.line, type: p.type, green,
      group: lotsOf(green).map((x) => `${x.lot}:${x.share}`).sort().join("+"), countries: p.countries,
      roasts: [...new Set(p.roasts.map((r) => r.use))], use: p.use, descriptors: p.descriptors, composition: p.composition,
      coded: { ...p.taste }, ...position(p, row, lotProcess)
    };
  });
  for (const a of coffees) for (const b of coffees) if (a.group !== b.group && (sameGreen(a.green, b.green) || namePrefix(a.name, b.name))) {
    const old = b.group; for (const c of coffees) if (c.group === old) c.group = a.group;
  }
  const by = new Map(coffees.map((c) => [c.slug, c])), D = (a, b, opt) => distance(a, b, S, opt);
  const alt = (a, b) => a.slug !== b.slug && a.group !== b.group && (a.decaf || !b.decaf);
  const sharesRoast = (a, b) => a.roasts.some((r) => b.roasts.includes(r));
  const dirBy = (id) => DIRECTIONS.find((d) => d.id === id);

  for (const c of coffees) {
    const others = coffees.filter((o) => alt(c, o));
    c.neighbours = others.map((o) => ({ o, d: D(c, o) })).sort((x, y) => x.d - y.d).slice(0, RULES.neighbours).map(({ o, d }) => ({ slug: o.slug, d: +d.toFixed(3), far: d > RULES.far }));
    c.directions = {};
    for (const dir of DIRECTIONS) {
      const cands = others.map((o) => {
        const step = dir.sign * (o[dir.axis] - c[dir.axis]); if (step < RULES.step) return null;
        const rest = D(c, o, { skip: dir.axis });
        return { o, rest, score: rest + RULES.overshoot * Math.max(0, step - 1) - (dir.id === "denser" && o.use.includes("Молочные напитки") ? RULES.milkBonus : 0) };
      }).filter(Boolean).sort((x, y) => x.score - y.score);
      c.directions[dir.id] = cands.length ? { slug: cands[0].o.slug, ranked: cands.slice(0, 4).map((x) => ({ slug: x.o.slug, score: +x.score.toFixed(3), far: x.rest > RULES.far })) } : { edge: true };
    }
  }

  const stem = (w) => w.toLowerCase().replace(/ё/g, "е").slice(0, 5);
  const ok = (w) => w.length >= 3 && !/^(сушен|сладк|темны|желты|черны|зелен|молоч|красн|ягодн|косто|с$|и$)/i.test(w);
  const words = (c) => new Set(c.descriptors.flatMap((d) => d.split(/\s+/)).filter(ok).map(stem));
  const otherDiff = (a, b, skip) => ["bright", "body", "unusual", "sweet"].filter((k) => k !== skip).map((k) => ({ k, d: b.coded[AXIS[k][0]] - a.coded[AXIS[k][0]] })).filter(({ k, d }) => (k === "sweet" ? Math.abs(d) >= 2 : Math.abs(d) >= 0.5)).sort((x, y) => Math.abs(y.d) * WEIGHTS[y.k] - Math.abs(x.d) * WEIGHTS[x.k]).find((x) => x.k !== "sweet");
  function moveLine(a, b, id, far = false) {
    const vs = (k) => `${AXIS[k][1]} ${num(b.coded[AXIS[k][0]])} вместо ${num(a.coded[AXIS[k][0]])}`, bits = [];
    if (id === "similar") {
      const same = ["bright", "body"].filter((k) => a.coded[AXIS[k][0]] === b.coded[AXIS[k][0]]);
      if (same.length) bits.push(same.length === 2 ? "та же кислотность и плотность" : `та же ${AXIS[same[0]][1]}`);
      const diff = otherDiff(a, b, null); if (diff) bits.push(vs(diff.k));
    } else {
      const dir = dirBy(id);
      if (Math.abs(b.coded[AXIS[dir.axis][0]] - a.coded[AXIS[dir.axis][0]]) >= 0.5) bits.push(vs(dir.axis));
      else {
        const more = dir.sign > 0 ? b : a, p = more.codes.filter((x) => EXP.has(x) || x === "wet-hull").map((x) => PROC_RU[x]);
        bits.push(dir.sign > 0 ? (p.length ? `обработка ${and(p)}` : more.excelsa ? "другой вид кофе, эксцельса" : "вкус менее привычный") : (p.length ? `без обработки «${and(p)}»` : more.excelsa ? "арабика, не эксцельса" : "вкус привычнее"));
      }
      const other = otherDiff(a, b, dir.axis); if (other) bits.push(vs(other.k));
    }
    const A = new Map(a.composition.map((x) => [normName(x.lot), x])), B = new Map(b.composition.map((x) => [normName(x.lot), x]));
    const l = [...B.keys()].filter((k) => A.has(k)).sort((p, q) => (B.get(q).share || 0) - (B.get(p).share || 0))[0];
    if (l) { const x = A.get(l).share || 100, y = B.get(l).share || 100; bits.push(x < 100 && y < 100 ? `в обоих ${B.get(l).lot}` : x < 100 ? `он есть в этой смеси (${x}%)` : `в нём ${y}% этого кофе`); }
    const has = (c, d) => d.split(/\s+/).some((w) => ok(w) && words(c).has(stem(w)));
    const pair = (d) => b.descriptors.find((e) => e.split(/\s+/).some((w) => ok(w) && new Set(d.split(/\s+/).filter(ok).map(stem)).has(stem(w))));
    const mine = a.descriptors.filter((d) => has(b, d)).map((d) => { const e = pair(d); return e && e.length < d.length ? e : d; });
    const theirs = b.descriptors.filter((d) => !has(a, d)), low = (xs) => xs.map((d) => d.toLowerCase());
    bits.push(mine.length ? `тоже ${low(mine).slice(0, 2).join(", ")}${theirs.length ? `; также добавляются ${low(theirs).slice(0, 2).join(", ")}` : ""}` : low(b.descriptors).slice(0, 3).join(", "));
    if (!sharesRoast(a, b)) bits.push(`обжарка только ${b.roasts.map((r) => (r === "Фильтр" ? "под фильтр" : "под эспрессо")).join(" и ")}`);
    if (a.decaf && !b.decaf) bits.push("с кофеином");
    if (far) bits.push("в остальном заметно другой");
    return cap(bits.join(" · "));
  }
  function moveCands(c, id) {
    const others = coffees.filter((o) => alt(c, o) && !OUT.has(o.slug)), roast = (o) => (sharesRoast(c, o) ? 0 : RULES.roastGap);
    if (id === "similar") return others.map((o) => { const d = D(c, o); return { o, rest: d, score: d + roast(o), far: d > RULES.far }; }).sort((x, y) => x.score - y.score);
    const dir = dirBy(id);
    return others.map((o) => {
      const step = dir.sign * (o[dir.axis] - c[dir.axis]);
      if ((id === "classic" && !(o.coded.ferment === 0 && !o.codes.some((x) => EXP.has(x)))) || step < RULES.step) return null;
      if (id === "softer" && (o.coded.density - c.coded.density > RULES.softerBody || o.unusual - c.unusual > RULES.softerWild)) return { o, wild: true };
      const rest = D(c, o, { skip: dir.axis });
      return { o, rest, far: rest > RULES.far, score: rest + RULES.overshoot * Math.max(0, step - 1) + roast(o) };
    }).filter(Boolean).sort((x, y) => (x.wild ? 1 : 0) - (y.wild ? 1 : 0) || x.score - y.score);
  }
  for (const c of coffees) {
    const unusualSide = c.coded.ferment >= RULES.unusualFrom ? "classic" : "unusual", otherUnusual = unusualSide === "unusual" ? "classic" : "unusual";
    const used = new Map(), moves = [], near = moveCands(c, "similar"), sim = near.find((x) => !x.far);
    const push = (slug, obj) => { used.set(slug, moves.length); moves.push({ slug, ...obj }); };
    sim ? push(sim.o.slug, { id: "similar", label: "Похожий", line: moveLine(c, sim.o, "similar") }) : moves.push({ id: "similar", label: "Похожий", edge: true });
    const taken = new Set([unusualSide]);
    for (const id0 of ["softer", "brighter", unusualSide]) {
      let id = id0, cands = moveCands(c, id).filter((x) => !x.wild);
      if (!cands.length) {
        for (const f of ["lighter", "denser", otherUnusual, "similar2"]) {
          if (taken.has(f)) continue;
          const fd = dirBy(f);
          if (fd && moves.some((m) => m.slug && fd.sign * (by.get(m.slug)[fd.axis] - c[fd.axis]) >= RULES.step)) continue;
          const okC = (f === "similar2" ? near.slice(1) : moveCands(c, f)).filter((x) => !x.wild && !x.far && !used.has(x.o.slug));
          if (okC.length) { id = f; cands = okC; break; }
        }
        if (id === id0) { moves.push({ id, label: dirBy(id).ru, edge: true }); continue; }
        taken.add(id);
      }
      const label = id === "similar2" ? "Тоже похожий" : dirBy(id).ru;
      let pick = cands[0];
      if (used.has(pick.o.slug)) {
        const altP = cands.find((r) => !used.has(r.o.slug));
        if (altP && !altP.far && altP.score <= pick.score + RULES.swap) pick = altP;
        else {
          const m = moves[used.get(pick.o.slug)], key = moveLine(c, pick.o, id).split(" · ")[0];
          if (!m.line.toLowerCase().includes(key.toLowerCase())) { const [first, ...rest] = m.line.split(" · "); m.line = [first, key.toLowerCase(), ...rest].join(" · "); }
          m.also = [...(m.also || []), { id, label }]; moves.push({ id, label, sharedWith: m.id }); continue;
        }
      }
      push(pick.o.slug, { id, label, far: pick.far, line: moveLine(c, pick.o, id === "similar2" ? "similar" : id, pick.far) });
    }
    const cards = () => moves.filter((m) => m.slug).length;
    for (const f of ["lighter", "denser", otherUnusual]) {
      if (cards() >= 6 || taken.has(f) || moves.some((m) => m.id === f)) continue;
      const pick = moveCands(c, f).find((x) => !x.wild && !x.far && !used.has(x.o.slug));
      if (pick) push(pick.o.slug, { id: f, label: dirBy(f).ru, line: moveLine(c, pick.o, f), extra: true });
    }
    for (const farOk of [false, true]) for (const x of near) {
      if (cards() >= 6 || ((x.wild || x.far) && !farOk) || used.has(x.o.slug)) continue;
      const far = !!(x.far || x.wild);
      push(x.o.slug, { id: "similar2", label: far ? "Ещё по вкусу" : "Тоже похожий", far, line: moveLine(c, x.o, "similar", far), extra: true });
    }
    const first = near.reduce((a, x) => (x.rest < a.rest ? x : a), near[0]);
    const nearest = { slug: first.o.slug, far: first.far, line: moveLine(c, first.o, "similar", first.far) };
    const joins = (m) => m.slug === nearest.slug || m.sharedWith === "similar" || (m.sharedWith && moves.find((x) => x.id === m.sharedWith)?.slug === nearest.slug);
    c.next = { moves, nearest, soldOut: { lead: nearest, moves: moves.filter((m) => m.id !== "similar").map((m) => (joins(m) ? { id: m.id, label: m.label, joinsLead: true } : m)) } };
  }

  const region = (cs) => {
    const m = Object.fromEntries(AXES.map((k) => [k, +(cs.reduce((s, c) => s + c[k], 0) / cs.length).toFixed(2)]));
    return { center: m, spread: Object.fromEntries(AXES.map((k) => [k, +Math.max(0.75, Math.sqrt(cs.reduce((s, c) => s + (c[k] - m[k]) ** 2, 0) / cs.length)).toFixed(2)])), coffees: cs.map((c) => c.slug) };
  };
  const anchors = {
    drinks: [
      { name: "капучино, латте", ...region(coffees.filter((c) => c.use.includes("Молочные напитки"))) },
      { name: "эспрессо", ...region(coffees.filter((c) => c.use.includes("Основной эспрессо"))) },
      { name: "фильтр, воронка", ...region(coffees.filter((c) => c.use.some((u) => /Фильтр|Ручное/.test(u)))) },
      { name: "пачка из супермаркета", center: { bright: 1, body: 4.5, unusual: -0.1 }, spread: { bright: 0.75, body: 0.75, unusual: 0.75 }, flavour: { cocoa: 0.5, nutty: 0.4, spice: 0.1 }, coffees: coffees.filter((c) => c.robusta).map((c) => c.slug) }
    ]
  };

  // Validate model invariants
  const fail = (m) => { throw new Error("taste model: " + m); };
  for (const a of coffees) {
    if ((/декаф|decaf/i.test(a.name + a.codes.join(" ")) || lotsOf(a.green).reduce((s, x) => s + (x.decaf ? x.share : 0), 0) >= 50) && !a.decaf) fail(`${a.name} not decaf`);
    if (["bright", "body", "unusual", "sweet"].some((k) => !Number.isFinite(a[k])) || Math.abs(a.lifts.bright) > RULES.lift + 1e-9) fail(`${a.name}: invalid axes`);
    for (const b of coffees) if ((a !== b && a.group !== b.group && (namePrefix(a.name, b.name) || sameGreen(a.green, b.green))) || Math.abs(D(a, b) - D(b, a)) > 1e-9) fail(`${a.name}/${b.name}: group or symmetry`);
    if (a.neighbours.some((x) => { const b = by.get(x.slug); return !b || b.group === a.group || (b.decaf && !a.decaf); })) fail(`${a.name}: bad neighbour`);
    for (const dir of DIRECTIONS) { const x = a.directions[dir.id], b = !x.edge && by.get(x.slug); if (b && (b.group === a.group || (b.decaf && !a.decaf) || dir.sign * (b[dir.axis] - a[dir.axis]) < RULES.step)) fail(`${a.name} → ${dir.id}`); }
    const slugs = a.next.moves.filter((m) => m.slug).map((m) => m.slug);
    if (new Set(slugs).size !== slugs.length || [...slugs, a.next.nearest.slug].some((s) => { const b = by.get(s); return OUT.has(s) || b.group === a.group || (b.decaf && !a.decaf); })) fail(`${a.name}: invalid next`);
    for (const m of a.next.moves) if (m.slug) { const dir = dirBy(m.id); if (dir && dir.sign * (by.get(m.slug)[dir.axis] - a[dir.axis]) < RULES.step) fail(`${a.name} → block ${m.id}`); }
  }
  return {
    generated: "build/taste.mjs",
    coffees: coffees.map(({ id, slug, name, short, line, type, group, countries, roasts, use, descriptors, coded, bright, body, unusual, sweet, flavour, codes, process, robusta, excelsa, decaf, neighbours, directions, next }) =>
      ({ id, slug, name, short, line, type, group, countries, roasts, use, descriptors, coded, position: { bright, body, unusual, sweet }, flavour, process, processing: codes, robusta, excelsa, decaf, neighbours, directions, next })),
    anchors, unmapped: [...unmapped]
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const m = model(), file = resolve(root, "src/data/taste.json");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(m, null, 1) + "\n");
  console.log(`src/data/taste.json: ${m.coffees.length} coffees` + (m.unmapped.length ? `, NO FAMILY: ${m.unmapped.join(", ")}` : ""));
}
