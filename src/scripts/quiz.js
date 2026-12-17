// Quiz scoring and pick selection shared by build/quiz.mjs and scripts/quizpage.js.
import { fit, START, AXES } from "./taste.js";
import { clamp, cap, and, area as mapArea, tasteWords } from "./util.js";

const STEP = 0.45, CONTRARY = /кислинк|мягче, чем|классичнее|необычнее/;
const AXIS = { softer: "bright", brighter: "bright", denser: "body", lighter: "body", unusual: "unusual", classic: "classic" };
const near = (x, y, own) => ["bright", "body"].every((k) => k === own || Math.abs(y.position[k] - x.position[k]) <= 1.1) && (own === "unusual" || own === "classic" || y.position.unusual - x.position.unusual <= 0.6);
const MOVES = {
  softer: (x, y) => y.position.bright - x.position.bright <= -STEP && y.position.body - x.position.body <= 1 && y.position.unusual - x.position.unusual <= 0.5,
  brighter: (x, y) => y.position.bright - x.position.bright >= STEP,
  denser: (x, y) => y.position.body - x.position.body >= STEP,
  lighter: (x, y) => y.position.body - x.position.body <= -STEP,
  unusual: (x, y) => y.position.unusual - x.position.unusual >= STEP && y.position.unusual >= 0.9,
  classic: (x, y) => x.position.unusual - y.position.unusual >= STEP && y.coded.ferment === 0 && y.position.unusual < 0.3
};

export function regionOf(a, D) {
  const R = D.rules, now = R.now[a.now] || R.now.none;
  let center, spread, flavour = null;
  if (now.start || !a.now) { center = { ...START.center }; spread = { ...START.spread }; }
  else {
    const roast = D.steps[0].options.find((o) => o.id === a.method)?.roast;
    const an = D.anchors[(a.milk === "yes" && now.milkAnchor) || (roast && now.methodAnchor?.[roast]) || now.anchor];
    center = { ...an.center }; spread = { ...now.spread };
  }
  const t = R.taste[a.taste];
  if (t && !t.spread) {
    center.bright += t.weight * (t.bright - center.bright);
    center.unusual += t.weight * (t.unusual - center.unusual);
    spread.bright = t.brightSpread; spread.unusual = t.unusualSpread; flavour = t.flavour;
  }
  const m = R.milk[a.milk] || R.milk.no;
  center.bright = clamp(center.bright + m.bright, 1, 4.6);
  center.body = clamp(center.body + m.body + (R.method?.[a.method] || 0), 2, 5);
  center.unusual = clamp(center.unusual, 0, 3.3);
  for (const k of AXES) { center[k] = +center[k].toFixed(3); spread[k] = +spread[k].toFixed(3); }
  return { center, spread, ...(flavour ? { flavour } : {}) };
}

export const eligible = (c, a) => !c.out && !c.decaf && (!a.method || a.method === "none" || c.methods[a.method]?.ok);

export function result(a, D, { form = null, only = null } = {}) {
  const W = D.words, region = regionOf(a, D);
  const pool = D.coffees.filter((c) => eligible(c, a) && (!only || only(c)));
  const untagged = (D.rules.milk[a.milk] || D.rules.milk.no).untagged;
  const cost = new Map(pool.map((c) => [c, fit(region, { ...c.position, flavour: c.flavour }, D.S) + (c.milk ? 0 : untagged)]));
  const spread = form ? form === "spread" : !a.taste || D.rules.taste[a.taste]?.spread;
  if (spread) for (const c of pool) if (!c.small) cost.set(c, cost.get(c) + 0.15);
  const byCost = [...pool].sort((x, y) => cost.get(x) - cost.get(y) || x.i - y.i), dist = (x, y) => D.dist[x.i][y.i];
  let picks;
  if (spread) {
    const SP = D.alternatives.spread, slots = a.milk === "yes" || SP.fullMethods.includes(a.method) ? SP.full : SP.plain;
    const inSlot = { soft: (c) => c.coded.acidity <= 2, mid: (c) => c.coded.acidity > 2 && c.coded.acidity < 3.5 && (slots !== SP.full || c.coded.density < 4), bright: (c) => c.coded.acidity >= 3.5, dense: (c) => c.coded.density >= 4 };
    const top = cost.get(byCost[0]), got = [], apart = (c) => got.every((g) => g.region !== c.region && dist(g, c) >= 0.8);
    for (const sl of slots) { const c = byCost.find((x) => !got.includes(x) && inSlot[sl](x) && cost.get(x) <= top + 1 && apart(x)); if (c) got.push(c); }
    if (!got.includes(byCost[0]) && got.length === 3) got.splice(got.indexOf(got.reduce((w, c) => (cost.get(c) > cost.get(w) ? c : w))), 1, byCost[0]);
    for (const strict of [true, false]) for (const c of byCost) if (got.length < 3 && !got.includes(c) && (strict ? apart(c) : got.every((g) => dist(g, c) >= 0.5))) got.push(c);
    picks = got.sort((x, y) => x.position.bright - y.position.bright || x.position.body - y.position.body).map((c) => ({ c, role: "spread", label: W.regions[c.region][0] }));
  } else {
    const first = byCost[0]; picks = [{ c: first, role: "first", label: W.moves.first }];
    const want = [...(D.alternatives[`${a.taste}-milk`] && a.milk === "yes" ? D.alternatives[`${a.taste}-milk`] : D.alternatives[a.taste] || []), ...D.alternatives.fallback];
    const tried = new Set();
    for (let d of want) {
      if (picks.length === 3) break;
      if (d === "body") d = first.position.body <= 3.4 ? "denser" : "lighter";
      if (tried.has(d)) continue; tried.add(d);
      let can = byCost.filter((c) => c !== first && !picks.some((p) => p.c === c || dist(p.c, c) < 0.6) && MOVES[d](first, c) && near(first, c, AXIS[d]) && cost.get(c) <= cost.get(first) + 1.5);
      if (a.milk === "yes" && !["bright", "wild"].includes(a.taste)) can = can.filter((c) => c.milk);
      else if (a.milk === "yes" && ["classic", "softer", "denser"].includes(d) && can.some((c) => c.milk)) can = can.filter((c) => c.milk);
      if (!can.length) continue;
      const best = can[0], page = [first.next[d], ...(first.dirs[d] || [])].map((s) => can.find((c) => c.slug === s)).find(Boolean);
      const usePage = page && cost.get(page) <= cost.get(best) + 0.25;
      picks.push({ c: usePage ? page : best, role: d, label: W.moves[d], from: usePage ? (page.slug === first.next[d] ? "page" : "model") : "region" });
    }
    for (const strict of [true, false]) for (const c of byCost) if (picks.length < 3 && !picks.some((p) => p.c === c) && (!strict || picks.every((p) => dist(p.c, c) >= 0.6))) picks.push({ c, role: "also", label: W.moves.also });
  }
  const out = picks.map((p) => ({ slug: p.c.slug, role: p.role, label: p.label, ...(p.from ? { from: p.from } : {}), ...reasons(p, a, region, D) }));
  return { mode: spread ? "spread" : "pick", region, area: mapArea(region, D.map.axes), summary: summary(a, picks[0].c, spread, D, out[0]), picks: out, catalogue: catalogue(a, D, picks[0].c) };
}

function setOf(c, a, W) {
  if (!a.method || a.method === "none") {
    const roast = c.roasts.includes("Эспрессо") ? "Эспрессо" : c.roasts[0];
    return { roast, grind: "В зернах", omni: !!c.omni, text: `В зёрнах, ${c.omni ? "омни-обжарка" : W.roast[roast]} — ${W.grindNote.none}` };
  }
  const f = c.methods[a.method], note = f.grind === "В зернах" ? W.grindNote[a.method] : W.grindNote.ground;
  return { roast: f.roast, grind: f.grind, omni: f.omni, text: `${f.omni ? "Омни-обжарка" : cap(W.roast[f.roast])}, ${W.grind[f.grind]}${note ? ` — ${note}` : ""}` };
}

function reasons(p, a, region, D) {
  const W = D.words, c = p.c, why = []; let but = null;
  if (p.role === "first" || p.role === "also") {
    const asked = a.taste && !D.rules.taste[a.taste]?.spread;
    const gaps = [
      ["bright", c.position.bright - region.center.bright, 0.9, ["мягче, чем вы описали", "кислинка ярче, чем вы описали"]],
      ["body", c.position.body - region.center.body, 1.1, a.now && a.now !== "none" ? ["легче, чем вы привыкли", "плотнее, чем вы привыкли"] : ["легче, чем подсказали ответы", "плотнее, чем подсказали ответы"]],
      ["unusual", c.position.unusual - region.center.unusual, 1.2, ["классичнее, чем вы просили", "необычнее, чем вы просили: с ферментацией"]]
    ].filter(([k, g, lim]) => Math.abs(g) >= lim && (asked || k === "body")).sort((x, y) => Math.abs(y[1]) / y[2] - Math.abs(x[1]) / x[2]);
    if (gaps.length) but = `Но ${gaps[0][3][gaps[0][1] > 0 ? 1 : 0]}.`;
    const fams = D.steps.find((st) => st.id === "taste").options.find((o) => o.id === a.taste)?.families;
    const hit = fams && c.notes.some((n) => n.f.some((f) => fams.includes(f)));
    if ((hit || (a.taste === "wild" && c.position.unusual >= 1)) && !CONTRARY.test(but || "")) why.push(W.tasteMatch[a.taste]);
  } else if (p.role !== "spread") why.push(W.moveWhy[p.role].replace(/\.$/, ""));
  if ((a.milk === "yes" || a.milk === "some") && c.milk) why.push(W.milk);
  if (a.now === "shop" && D.anchors["пачка из супермаркета"].coffees.includes(c.slug) && p.role !== "spread") why.push(W.shop);
  if (!but && a.milk === "yes" && !c.milk) but = `Но ${W.milkNot}.`;
  return { why, taste: tasteWords(c, W), but, set: setOf(c, a, W) };
}

function summary(a, first, spread, D, card) {
  const W = D.words;
  if (spread) return [W.spread];
  const list = and([(a.milk === "yes" || a.milk === "some") && first.milk ? W.because[`milk-${a.milk}`] : "", a.now && a.now !== "none" ? W.because[`now-${a.now}`] : "", CONTRARY.test(card?.but || "") ? "" : W.because[`taste-${a.taste}`] || ""].filter(Boolean));
  const adj = first.position.unusual >= 1.5 ? W.unusualStart : W.regions[first.region][1];
  return [`Начните ${/^с[^аеёиоуыэюя]/.test(adj) ? "со" : "с"} ${adj} кофе${list ? `: вы ${list}` : ""}.`];
}

export function catalogue(a, D, first = null) {
  const tp = { choc: ["acid", "low"], bright: ["acid", "high"], wild: ["chip", "unusual"] }[a.taste], live = D.coffees.filter((c) => !c.out), tests = [];
  if (a.method && a.method !== "none") tests.push(["method", a.method, (c) => c.methods[a.method].ok]);
  if (a.milk === "yes") tests.push(["chip", "milk", (c) => c.chips.includes("milk")]);
  if (tp) tests.push([...tp, tp[0] === "acid" ? (c) => c.axes.acid === tp[1] : (c) => c.chips.includes("unusual")]);
  let use = tests;
  const n = (ls) => live.filter((c) => ls.every(([, , t]) => t(c))).length;
  while (use.length && (n(use) < 3 || (first && !use.every(([, , t]) => t(first))))) use = use.slice(0, -1);
  return { params: use.map(([k, v]) => [k, v]), n: n(use) };
}

export function answered(a, D) {
  let i = 0;
  for (const s of D.steps) { if (!a[s.id] || !s.options.some((o) => o.id === a[s.id])) break; i++; }
  return i;
}
