// Catalog choosing arithmetic shared by build/choose.mjs and scripts/filters.js.
import { fit } from "./taste.js";

const SCALE = { acidity: "coded", density: "coded", ferment: "coded", sweetness: "coded", bright: "position", body: "position", unusual: "position" };

export function methodFit(c, m) {
  const own = m.roast === "any" || c.roasts.includes(m.roast), ok = own || !!c.omni;
  const roast = m.roast === "any" ? (c.roasts.includes(m.prefer) ? m.prefer : c.roasts[0]) : own ? m.roast : ok ? c.roasts[0] : null;
  const grind = c.grind.includes(m.grind) ? m.grind : c.grind.includes("В зернах") ? "В зернах" : c.grind[0];
  return { ok, roast, grind, omni: !!c.omni };
}

export function meets(c, when) {
  for (const [k, v] of Object.entries(when)) {
    if (k === "use") { if (!c.use.includes(v)) return false; }
    else if (k === "line" || k === "type") { if (c[k] !== v) return false; }
    else if (k === "decaf") { if (!!c.decaf !== v) return false; }
    else if (SCALE[k]) {
      const x = c[SCALE[k]]?.[k];
      if (x == null || (v.min != null && x < v.min) || (v.max != null && x > v.max)) return false;
    } else throw new Error(`choose: unknown condition ${k}`);
  }
  return true;
}

export function rank(coffees, conditions, { dist = () => 0, nearMax = 3, nearMaxEmpty = 6 } = {}) {
  const live = coffees.filter((c) => !c.out);
  if (!conditions.length) return { exact: live, near: [], rest: coffees.filter((c) => c.out), empty: false };
  const scored = live.map((c) => ({ c, missing: conditions.filter((k) => !k.test(c)) }));
  const exact = scored.filter((s) => !s.missing.length).map((s) => s.c);
  const misses = scored.filter((s) => s.missing.length), fewest = Math.min(...misses.map((s) => s.missing.length));
  const targets = exact.length ? exact : coffees.filter((c) => c.out && conditions.every((k) => k.test(c)));
  const toTarget = (c) => (targets.length ? Math.min(...targets.map((e) => dist(c, e))) : 0);
  const own = (s) => s.missing.reduce((a, k) => a + (k.near ? k.near(s.c) : 0), 0);
  const tier = (s) => (s.missing.some((k) => k.method) ? 1 : own(s) > 1 ? 2 : 0);
  const near = misses.filter((s) => s.missing.length === fewest && (exact.length || fewest < conditions.length || conditions.some((k) => k.near) || targets.length))
    .map((s) => ({ ...s, t: tier(s), o: own(s), d: toTarget(s.c) }))
    .sort((a, b) => a.t - b.t || a.o - b.o || a.d - b.d)
    .slice(0, exact.length ? nearMax : nearMaxEmpty);
  const inNear = new Set(near.map((s) => s.c));
  return { exact, near: near.map((s) => ({ c: s.c, missing: s.missing.map((k) => k.miss(s.c)) })), rest: coffees.filter((c) => !exact.includes(c) && !inNear.has(c)), empty: !exact.length };
}

export function forYou(coffees, region, { picks = [], method = null, least = 3, most = 8 } = {}) {
  const pool = coffees.filter((c) => !c.out && !c.decaf && (!method || method === "none" || c.methods[method]?.ok));
  const r = { center: region.center, spread: region.spread }, cost = new Map(pool.map((c) => [c, fit(r, c.position)]));
  const set = new Set(picks.filter((s) => pool.some((c) => c.slug === s)));
  for (const c of [...pool].sort((a, b) => cost.get(a) - cost.get(b) || a.i - b.i)) if (set.size < most && (cost.get(c) <= 1 || set.size < least)) set.add(c.slug);
  return set;
}

export function nearOf(c, chip) {
  let s = 0;
  for (const [k, v] of Object.entries(chip.when)) {
    if (meets(c, { [k]: v })) continue;
    const x = SCALE[k] ? c[SCALE[k]]?.[k] : null;
    s += x == null || typeof v !== "object" ? 1 : v.min != null && x < v.min ? v.min - x : x - v.max;
  }
  return s;
}

export const roastMiss = (c) => (c.omni ? "омни-обжарка" : c.roasts.length === 1 ? `обжариваем только под ${c.roasts[0].toLowerCase()}` : "нет такой обжарки");

export function layout(points, { x0, x1, y0, y1, aspect = 1.6, r = 0.03, keepX = 1.6, gap = 1.1 } = {}) {
  const W = x1 - x0, H = y1 - y0, h = 1 / aspect, d = 2 * r * gap, row = d * Math.sqrt(3) / 2, slots = [];
  const home = points.map((p) => ({ ...p, u: (p.x - x0) / W, v: (1 - (p.y - y0) / H) * h }));
  for (let j = 0, v = r; v <= h - r + 1e-9; j++, v += row)
    for (let u = r + (j % 2 ? d / 2 : 0); u <= 1 - r + 1e-9; u += d) slots.push({ u, v });
  const pairs = [];
  for (let i = 0; i < home.length; i++) for (let k = 0; k < slots.length; k++) pairs.push([Math.hypot(keepX * (slots[k].u - home[i].u), slots[k].v - home[i].v), i, k]);
  pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const at = new Array(home.length), taken = new Set();
  for (const [, i, k] of pairs) if (at[i] == null && !taken.has(k)) { at[i] = k; taken.add(k); }
  return home.map((p, i) => ({ id: p.id, x: p.x, y: p.y, u: +slots[at[i]].u.toFixed(4), v: +(slots[at[i]].v / h).toFixed(4) }));
}

export function clearance(L, { aspect = 1.6, r = 0.03 } = {}) {
  let m = Infinity;
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) m = Math.min(m, Math.hypot(L[i].u - L[j].u, (L[i].v - L[j].v) / aspect) / (2 * r));
  return m;
}
