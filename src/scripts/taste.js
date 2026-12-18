// Taste model arithmetic: flavour similarity, coffee distance, visitor region fit, and update.

export const WEIGHTS = {
  bright: 1,
  body: 0.75,
  unusual: 0.85,
  sweet: 0.35,
  flavour: 1.4,
  process: 0.6
};

export const AXES = ["bright", "body", "unusual"];

export const START = {
  center: { bright: 2.5, body: 3.5, unusual: 0.5 },
  spread: { bright: 1.5, body: 1.5, unusual: 1.5 }
};

/** Compute symmetric pairwise similarity matrix for flavour families on the flavour wheel. */
export function familyMatrix(families, { spread, sameTier, pairs = [] }) {
  const matrix = {};
  for (const a of families) {
    matrix[a.id] = {};
    for (const b of families) {
      const diff = Math.abs(a.angle - b.angle) % 360;
      const arc = Math.min(diff, 360 - diff);
      let sim = Math.max(0, 1 - arc / spread);
      if (a.id !== b.id && a.tier === b.tier) sim = Math.max(sim, sameTier);
      matrix[a.id][b.id] = a.id === b.id ? 1 : +sim.toFixed(3);
    }
  }
  for (const [a, b, value] of pairs) {
    matrix[a][b] = matrix[b][a] = value;
  }
  return matrix;
}

/** Generalized cosine similarity between two flavour profiles under similarity matrix `S`. */
export function flavourSim(left, right, similarity) {
  if (!left || !right || !similarity) return 0;
  const dot = (a, b) => {
    let sum = 0;
    for (const i in a) {
      for (const j in b) {
        sum += a[i] * b[j] * (similarity[i]?.[j] ?? 0);
      }
    }
    return sum;
  };
  const normA = dot(left, left);
  const normB = dot(right, right);
  return normA && normB ? dot(left, right) / Math.sqrt(normA * normB) : 0;
}

/** Total variation distance (0..1) between two coffee processing distributions. */
export function processGap(left, right) {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  let sum = 0;
  for (const key of keys) sum += Math.abs((left[key] || 0) - (right[key] || 0));
  return sum / 2;
}

/** Weighted Euclidean distance between two coffees in taste space. */
export function distance(a, b, similarity, { skip = null, w = WEIGHTS } = {}) {
  let sumSq = (w.flavour * (1 - flavourSim(a.flavour, b.flavour, similarity))) ** 2;
  for (const axis of ["bright", "body", "unusual", "sweet"]) {
    if (axis !== skip) sumSq += (w[axis] * (a[axis] - b[axis])) ** 2;
  }
  if (a.process && b.process) {
    sumSq += (w.process * processGap(a.process, b.process)) ** 2;
  }
  return Math.sqrt(sumSq);
}

/** Normalized Mahalanobis-like distance from a visitor's taste region to a coffee position. */
export function fit(region, position, similarity) {
  let sumSq = 0;
  for (const axis of AXES) {
    const spread = Math.max(0.05, Number(region.spread[axis]) || 0.5);
    sumSq += ((position[axis] - region.center[axis]) / spread) ** 2;
  }
  if (region.flavour && position.flavour && similarity) {
    sumSq += (WEIGHTS.flavour * (1 - flavourSim(region.flavour, position.flavour, similarity))) ** 2;
  }
  return Math.sqrt(sumSq / AXES.length);
}

/** Move and tighten a visitor's taste region given feedback answers ("less" | "ok" | "more"). */
export function update(region, position, answers) {
  const center = { ...region.center };
  const spread = { ...region.spread };
  for (const axis of AXES) {
    const ans = answers[axis];
    if (ans !== "less" && ans !== "ok" && ans !== "more") continue;
    const target =
      ans === "less"
        ? Math.min(center[axis], position[axis] - 0.75)
        : ans === "more"
          ? Math.max(center[axis], position[axis] + 0.75)
          : position[axis];
    center[axis] += 0.5 * (target - center[axis]);
    spread[axis] = Math.max(0.5, spread[axis] * (ans === "ok" ? 0.7 : 0.85));
  }
  return { ...region, center, spread };
}
