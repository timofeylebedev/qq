// Taste model arithmetic: flavour similarity, coffee distance, visitor region fit and update.
export const WEIGHTS = { bright: 1, body: 0.75, unusual: 0.85, sweet: 0.35, flavour: 1.4, process: 0.6 };
export const AXES = ["bright", "body", "unusual"];
export const START = { center: { bright: 2.5, body: 3.5, unusual: 0.5 }, spread: { bright: 1.5, body: 1.5, unusual: 1.5 } };

export function familyMatrix(families, { spread, sameTier, pairs = [] }) {
  const S = {};
  for (const a of families) {
    S[a.id] = {};
    for (const b of families) {
      const d = Math.abs(a.angle - b.angle) % 360, arc = Math.min(d, 360 - d);
      let s = Math.max(0, 1 - arc / spread);
      if (a.id !== b.id && a.tier === b.tier) s = Math.max(s, sameTier);
      S[a.id][b.id] = a.id === b.id ? 1 : +s.toFixed(3);
    }
  }
  for (const [a, b, v] of pairs) S[a][b] = S[b][a] = v;
  return S;
}

export function flavourSim(p, q, S) {
  const dot = (x, y) => { let s = 0; for (const i in x) for (const j in y) s += x[i] * y[j] * (S[i]?.[j] ?? 0); return s; };
  const pp = dot(p, p), qq = dot(q, q);
  return pp && qq ? dot(p, q) / Math.sqrt(pp * qq) : 0;
}

export const processGap = (p, q) => [...new Set([...Object.keys(p), ...Object.keys(q)])].reduce((s, k) => s + Math.abs((p[k] || 0) - (q[k] || 0)), 0) / 2;

export function distance(a, b, S, { skip = null, w = WEIGHTS } = {}) {
  let s = (w.flavour * (1 - flavourSim(a.flavour, b.flavour, S))) ** 2;
  for (const k of ["bright", "body", "unusual", "sweet"]) if (k !== skip) s += (w[k] * (a[k] - b[k])) ** 2;
  if (a.process && b.process) s += (w.process * processGap(a.process, b.process)) ** 2;
  return Math.sqrt(s);
}

export function fit(region, pos, S) {
  let s = AXES.reduce((acc, k) => acc + ((pos[k] - region.center[k]) / region.spread[k]) ** 2, 0);
  if (region.flavour) s += (WEIGHTS.flavour * (1 - flavourSim(region.flavour, pos.flavour, S))) ** 2;
  return Math.sqrt(s / AXES.length);
}

export function update(region, pos, answers) {
  const center = { ...region.center }, spread = { ...region.spread };
  for (const k of AXES) {
    const a = answers[k]; if (!a) continue;
    const target = a === "less" ? Math.min(center[k], pos[k] - 0.75) : a === "more" ? Math.max(center[k], pos[k] + 0.75) : pos[k];
    center[k] += 0.5 * (target - center[k]);
    spread[k] = Math.max(0.5, spread[k] * (a === "ok" ? 0.7 : 0.85));
  }
  return { ...region, center, spread };
}
