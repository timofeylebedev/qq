// Catalog choosing arithmetic shared by build/choose.mjs and scripts/filters.js.
import { fit } from "./taste.js";

const SCALE_SOURCE = {
  acidity: "coded",
  density: "coded",
  ferment: "coded",
  sweetness: "coded",
  bright: "position",
  body: "position",
  unusual: "position"
};

/** Determine whether a coffee fits a brewing method and which roast/grind QQ recommends. */
export function methodFit(coffee, method) {
  const hasOwnRoast = method.roast === "any" || coffee.roasts.includes(method.roast);
  const ok = hasOwnRoast || !!coffee.omni;
  const roast =
    method.roast === "any"
      ? coffee.roasts.includes(method.prefer)
        ? method.prefer
        : coffee.roasts[0]
      : hasOwnRoast
        ? method.roast
        : ok
          ? coffee.roasts[0]
          : null;
  const grind = coffee.grind.includes(method.grind)
    ? method.grind
    : coffee.grind.includes("В зернах")
      ? "В зернах"
      : coffee.grind[0];
  return { ok, roast, grind, omni: !!coffee.omni };
}

/** Evaluate a declarative filter condition object against a coffee. */
export function meets(coffee, when) {
  for (const [key, expected] of Object.entries(when)) {
    if (key === "use") {
      if (!coffee.use.includes(expected)) return false;
    } else if (key === "line" || key === "type") {
      if (coffee[key] !== expected) return false;
    } else if (key === "decaf") {
      if (!!coffee.decaf !== expected) return false;
    } else if (SCALE_SOURCE[key]) {
      const value = coffee[SCALE_SOURCE[key]]?.[key];
      if (value == null) return false;
      if (expected.min != null && value < expected.min) return false;
      if (expected.max != null && value > expected.max) return false;
    } else {
      throw new Error(`choose: unknown condition "${key}"`);
    }
  }
  return true;
}

/** Rank catalog coffees into exact matches, nearest fallbacks, and remaining items. */
export function rank(coffees, conditions, { dist = () => 0, nearMax = 3, nearMaxEmpty = 6 } = {}) {
  const inStock = coffees.filter((c) => !c.out);
  if (!conditions.length) {
    return { exact: inStock, near: [], rest: coffees.filter((c) => c.out), empty: false };
  }

  const scored = inStock.map((coffee) => ({
    c: coffee,
    missing: conditions.filter((cond) => !cond.test(coffee))
  }));
  const exact = scored.filter((entry) => entry.missing.length === 0).map((entry) => entry.c);
  const misses = scored.filter((entry) => entry.missing.length > 0);
  const fewestMissed = misses.length ? Math.min(...misses.map((entry) => entry.missing.length)) : Infinity;

  const targets = exact.length
    ? exact
    : coffees.filter((coffee) => coffee.out && conditions.every((cond) => cond.test(coffee)));
  const distanceToTarget = (coffee) =>
    targets.length ? Math.min(...targets.map((target) => dist(coffee, target))) : 0;

  const missPenalty = (entry) => entry.missing.reduce((sum, cond) => sum + (cond.near ? cond.near(entry.c) : 0), 0);
  const tierOf = (entry) => (entry.missing.some((cond) => cond.method) ? 1 : missPenalty(entry) > 1 ? 2 : 0);

  const allowNear =
    exact.length > 0 ||
    fewestMissed < conditions.length ||
    conditions.some((cond) => cond.near) ||
    targets.length > 0;

  const nearEntries = allowNear
    ? misses
        .filter((entry) => entry.missing.length === fewestMissed)
        .map((entry) => ({
          ...entry,
          tier: tierOf(entry),
          own: missPenalty(entry),
          d: distanceToTarget(entry.c)
        }))
        .sort((a, b) => a.tier - b.tier || a.own - b.own || a.d - b.d)
        .slice(0, exact.length ? nearMax : nearMaxEmpty)
    : [];

  const exactSet = new Set(exact);
  const nearSet = new Set(nearEntries.map((entry) => entry.c));
  return {
    exact,
    near: nearEntries.map((entry) => ({ c: entry.c, missing: entry.missing.map((cond) => cond.miss(entry.c)) })),
    rest: coffees.filter((coffee) => !exactSet.has(coffee) && !nearSet.has(coffee)),
    empty: exact.length === 0
  };
}

/** Compute the "Для вас" coffee slug set from a saved quiz/feedback taste region. */
export function forYou(coffees, region, { picks = [], method = null, least = 3, most = 8 } = {}) {
  const pool = coffees.filter(
    (c) => !c.out && !c.decaf && (!method || method === "none" || c.methods[method]?.ok)
  );
  const baseRegion = { center: region.center, spread: region.spread };
  const cost = new Map(pool.map((c) => [c, fit(baseRegion, c.position)]));
  const poolSlugs = new Set(pool.map((c) => c.slug));
  const selected = new Set(picks.filter((slug) => poolSlugs.has(slug)));

  const sorted = [...pool].sort((a, b) => cost.get(a) - cost.get(b) || a.i - b.i);
  for (const coffee of sorted) {
    if (selected.size >= most) break;
    if (cost.get(coffee) <= 1 || selected.size < least) selected.add(coffee.slug);
  }
  return selected;
}

/** Distance penalty for how far a coffee is from satisfying a chip/axis condition. */
export function nearOf(coffee, chip) {
  let penalty = 0;
  for (const [key, expected] of Object.entries(chip.when)) {
    if (meets(coffee, { [key]: expected })) continue;
    const val = SCALE_SOURCE[key] ? coffee[SCALE_SOURCE[key]]?.[key] : null;
    if (val == null || typeof expected !== "object") {
      penalty += 1;
    } else if (expected.min != null && val < expected.min) {
      penalty += expected.min - val;
    } else if (expected.max != null && val > expected.max) {
      penalty += val - expected.max;
    } else {
      penalty += 1;
    }
  }
  return penalty;
}

/** Explain why a coffee missed a brewing-method roast requirement. */
export function roastMiss(coffee) {
  if (coffee.omni) return "омни-обжарка";
  if (coffee.roasts.length === 1) return `обжариваем только под ${coffee.roasts[0].toLowerCase()}`;
  return "нет такой обжарки";
}

/** Place coffee dots onto a non-overlapping hexagonal grid preserving relative map position. */
export function layout(points, { x0, x1, y0, y1, aspect = 1.6, r = 0.03, keepX = 1.6, gap = 1.1 } = {}) {
  const spanX = x1 - x0;
  const spanY = y1 - y0;
  const height = 1 / aspect;
  const diameter = 2 * r * gap;
  const rowHeight = (diameter * Math.sqrt(3)) / 2;

  const slots = [];
  for (let row = 0, v = r; v <= height - r + 1e-9; row++, v += rowHeight) {
    for (let u = r + (row % 2 ? diameter / 2 : 0); u <= 1 - r + 1e-9; u += diameter) {
      slots.push({ u, v });
    }
  }
  if (points.length > slots.length) {
    throw new Error(`choose.layout: ${points.length} points exceed ${slots.length} available map slots`);
  }

  const normalized = points.map((pt) => ({
    ...pt,
    u: (pt.x - x0) / spanX,
    v: (1 - (pt.y - y0) / spanY) * height
  }));

  const pairs = [];
  for (let i = 0; i < normalized.length; i++) {
    for (let k = 0; k < slots.length; k++) {
      const d = Math.hypot(keepX * (slots[k].u - normalized[i].u), slots[k].v - normalized[i].v);
      pairs.push([d, i, k]);
    }
  }
  pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);

  const assigned = new Array(normalized.length);
  const taken = new Set();
  for (const [, ptIdx, slotIdx] of pairs) {
    if (assigned[ptIdx] == null && !taken.has(slotIdx)) {
      assigned[ptIdx] = slotIdx;
      taken.add(slotIdx);
    }
  }

  return normalized.map((pt, idx) => ({
    id: pt.id,
    x: pt.x,
    y: pt.y,
    u: +slots[assigned[idx]].u.toFixed(4),
    v: +(slots[assigned[idx]].v / height).toFixed(4)
  }));
}

/** Compute minimum normalized center-to-center clearance ratio across placed dots. */
export function clearance(placed, { aspect = 1.6, r = 0.03 } = {}) {
  let minRatio = Infinity;
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const ratio = Math.hypot(placed[i].u - placed[j].u, (placed[i].v - placed[j].v) / aspect) / (2 * r);
      if (ratio < minRatio) minRatio = ratio;
    }
  }
  return minRatio;
}
