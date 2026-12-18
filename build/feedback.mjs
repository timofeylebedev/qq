// Build src/data/feedback.json and exhaustively verify every coffee x method x milk x answer combination.
import { isMain, readJson, writeJsonIfChanged } from "./lib.mjs";
import { replay, baseRegion, nextOf, tasteName } from "../src/scripts/feedback.js";

const OUT_PATH = "src/data/feedback.json";
const CODED_FIELD = { bright: "acidity", body: "density", unusual: "ferment" };
const DIR_AXIS = {
  softer: ["bright", -1],
  brighter: ["bright", 1],
  lighter: ["body", -1],
  denser: ["body", 1],
  classic: ["unusual", -1],
  unusual: ["unusual", 1]
};
const RULE_KEYS = ["ask", "axes", "issues", "methodFromGrind", "methodFromRoast", "weights", "show", "next"];
const QUIZ_WORD_KEYS = ["acidity", "body", "unusual", "regions", "robusta", "roast", "grind"];

const fail = (msg) => {
  throw new Error(`build/feedback.mjs: ${msg}`);
};

const stripAbout = ({ $about, ...rest }) => rest;

/** Build feedback payload and exhaustively verify every coffee x method x milk x answer invariant. */
export function build({
  config = readJson("data/feedback.json"),
  quiz = readJson("src/data/quiz.json"),
  choose = readJson("src/data/choose.json"),
  taste = readJson("src/data/taste.json"),
  products = readJson("src/data/products.json").products,
  site = readJson("data/site.json")
} = {}) {
  if (/Оценка Q|"q"\s*:/.test(JSON.stringify(config))) fail("rule reads «Оценка Q»");

  const tasteBySlug = new Map(taste.coffees.map((c) => [c.slug, c]));
  const productBySlug = new Map(products.map((p) => [p.slug, p]));
  const unavailable = new Set(site.shop.unavailable);
  const methodById = new Map(choose.methods.map((m) => [m.id, m]));

  const payload = {
    generated: "build/feedback.mjs",
    rules: Object.fromEntries(RULE_KEYS.map((k) => [k, stripAbout(config[k])])),
    words: config.words,
    methods: Object.fromEntries(choose.methods.map((m) => [m.id, { ru: m.ru, short: m.short, roast: m.roast }])),
    axes: choose.map.axes,
    S: quiz.S,
    dist: quiz.dist,
    quizWords: Object.fromEntries(QUIZ_WORD_KEYS.map((k) => [k, quiz.words[k]])),
    limits: Object.fromEntries(
      ["bright", "body", "unusual"].map((axis) => {
        const vals = quiz.coffees.map((c) => c.position[axis]);
        return [axis, [+Math.min(...vals).toFixed(3), +Math.max(...vals).toFixed(3)]];
      })
    ),
    coffees: quiz.coffees.map(
      ({
        slug, name, i, out, decaf, milk, region, map, roasts, omni, robusta,
        coded, position, flavour, descriptors, methods, next, dirs
      }) => ({
        slug, name, i, out, decaf, milk, region, map, roasts, omni, robusta,
        coded, position, flavour, descriptors, methods, next, dirs
      })
    )
  };

  for (const axis of ["bright", "body", "unusual"]) {
    if (!config.axes[axis]) fail(`axes.${axis} missing`);
  }
  for (const [issueId, spec] of Object.entries(payload.rules.issues)) {
    if (!spec.label || !spec.reply) fail(`issues.${issueId} incomplete`);
  }

  const bySlug = new Map(payload.coffees.map((c) => [c.slug, c]));
  const values = ["less", "ok", "more"];
  const combos = [];
  for (const bright of values) {
    for (const body of values) {
      for (const unusual of [...values, undefined]) {
        combos.push({ bright, body, unusual });
      }
    }
  }

  function verifyNext(key, suggestion, coffee, answer, methodId, tasted) {
    if (!suggestion.picks.length && suggestion.mode !== "edge") fail(`${key}: nothing offered`);
    if (new Set(suggestion.picks.map((p) => p.slug)).size !== suggestion.picks.length) fail(`${key}: duplicate coffee`);

    const sourceCoded = tasteBySlug.get(coffee.slug).coded;
    const wantedAxes = Object.entries({
      bright: answer.bright,
      body: answer.body,
      unusual: answer.unusual
    }).filter(([, val]) => val === "less" || val === "more");

    for (const pick of suggestion.picks) {
      const product = productBySlug.get(pick.slug);
      const modelEntry = tasteBySlug.get(pick.slug);
      const method = methodById.get(methodId);
      if (unavailable.has(pick.slug) || modelEntry.decaf || /декаф|decaf/i.test(product.name)) {
        fail(`${key}: invalid pick ${pick.slug}`);
      }
      if (method && method.roast !== "any" && !bySlug.get(pick.slug).omni && !product.roasts.some((r) => r.use === method.roast)) {
        fail(`${key}: wrong roast ${pick.slug}`);
      }
      if (!["again", "fit", "method"].includes(pick.role) && tasted.has(pick.slug)) {
        fail(`${key}: repeats ${pick.slug}`);
      }
      if (pick.role === "again" && pick.slug !== coffee.slug) fail(`${key}: wrong again ${pick.slug}`);
      if ([pick.label, pick.text].some((w) => !w || /undefined|null|NaN|\{/.test(w))) {
        fail(`${key}: broken word ${pick.slug}`);
      }
      if (pick.role === "move") {
        for (const dirId of pick.dirs) {
          const [axis, sign] = DIR_AXIS[dirId];
          const diff = (modelEntry.coded[CODED_FIELD[axis]] - sourceCoded[CODED_FIELD[axis]]) * sign;
          if (diff < 0 || (diff === 0 && axis !== "unusual")) {
            fail(`${key}: ${pick.slug} wrong direction ${dirId}`);
          }
        }
      }
      if (pick.role !== "again") {
        for (const [axis, val] of wantedAxes) {
          const sign = val === "less" ? -1 : 1;
          if ((modelEntry.coded[CODED_FIELD[axis]] - sourceCoded[CODED_FIELD[axis]]) * sign < -0.5) {
            fail(`${key}: ${pick.slug} against ${axis}`);
          }
        }
      }
      if (!["again", "method"].includes(pick.role)) {
        for (const axis of ["bright", "body", "unusual"]) {
          if (wantedAxes.some(([w]) => w === axis)) continue;
          const diff = modelEntry.coded[CODED_FIELD[axis]] - sourceCoded[CODED_FIELD[axis]];
          if ((axis !== "unusual" && Math.abs(diff) > 1.5) || (axis === "unusual" && Math.abs(diff) >= 2)) {
            fail(`${key}: ${pick.slug} jumps ${diff} on ${axis}`);
          }
        }
      }
    }

    if (!suggestion.lead || /undefined|null|NaN|\{/.test(suggestion.lead)) fail(`${key}: broken lead`);
    if (suggestion.picks.some((p) => p.role === "method") && coffee.methods[methodId]?.ok) {
      fail(`${key}: spurious method fallback`);
    }
    if (/Возьмите его снова/.test(suggestion.lead) && !suggestion.picks.some((p) => p.role === "again")) {
      fail(`${key}: missing again card`);
    }
    if (suggestion.mode === "edge" && suggestion.edge === "most") {
      const [axis, sign] = DIR_AXIS[suggestion.dirs[0]];
      const hasFurther = payload.coffees.some(
        (c) =>
          !c.out &&
          !c.decaf &&
          c !== coffee &&
          (tasteBySlug.get(c.slug).coded[CODED_FIELD[axis]] - sourceCoded[CODED_FIELD[axis]]) * sign > 0.5
      );
      if (hasFurther) fail(`${key}: false edge-most`);
    }
  }

  let checked = 0;
  const today = "2026-08-20T10:00";
  const activeCoffees = payload.coffees.filter((c) => !c.out && !c.decaf);

  for (const coffee of activeCoffees) {
    for (const method of choose.methods) {
      for (const milk of [false, true]) {
        for (const combo of combos) {
          if ((coffee.position.unusual < config.axes.unusual.askFrom) === !!combo.unusual) continue;
          const answer = {
            order: "o1",
            slug: coffee.slug,
            at: today,
            roast: coffee.methods[method.id]?.ok ? coffee.methods[method.id].roast : coffee.roasts[0],
            method: method.id,
            milk,
            ...combo
          };
          const base = baseRegion({ first: [coffee.slug] }, payload);
          const state = replay(base, [answer], payload);
          const key = `${coffee.slug}.${method.id}.${milk ? "m" : "b"}.${combo.bright}/${combo.body}/${combo.unusual ?? "-"}`;

          for (const axis of ["bright", "body", "unusual"]) {
            const delta = state.region.center[axis] - base.region.center[axis];
            if ((combo[axis] === "less" && delta > 1e-9) || (combo[axis] === "more" && delta < -1e-9) || (!combo[axis] && Math.abs(delta) > 1e-9)) {
              fail(`${key}: bad shift ${axis}`);
            }
          }
          verifyNext(key, nextOf(state, payload, { method: method.id, milk, bought: [coffee.slug] }), coffee, answer, method.id, new Set([coffee.slug]));
          checked++;
        }
      }
    }
  }

  // Non-taste issues must never move the visitor's taste region.
  for (const coffee of activeCoffees) {
    for (const issue of Object.keys(config.issues)) {
      const base = baseRegion({ first: [coffee.slug] }, payload);
      const state = replay(
        base,
        [{ order: "o1", slug: coffee.slug, at: today, roast: coffee.roasts[0], method: choose.methods[0].id, issue, bright: "less", body: "more" }],
        payload
      );
      if (JSON.stringify(state.region) !== JSON.stringify(base.region) || state.n) {
        fail(`${coffee.slug}: issue moved visitor`);
      }
    }
  }

  // Wrong-roast feedback must apply the configured dampening weight.
  const filterOnly = activeCoffees.find((c) => c.roasts.length === 1 && c.roasts[0] === "Фильтр" && !c.omni);
  if (filterOnly) {
    const base = baseRegion({ first: [filterOnly.slug] }, payload);
    const full = replay(base, [{ order: "o", slug: filterOnly.slug, at: today, roast: "Фильтр", method: "pourover", bright: "less", body: "ok" }], payload);
    const half = replay(base, [{ order: "o", slug: filterOnly.slug, at: today, roast: "Фильтр", method: "espresso", bright: "less", body: "ok" }], payload);
    const expected = (base.region.center.bright - full.region.center.bright) * config.weights.wrongRoast;
    const actual = base.region.center.bright - half.region.center.bright;
    if (!(Math.abs(actual - expected) < 0.01)) fail("wrongRoast weight");
  }

  // Dynamic 3-coffee sequence for tasteName threshold check (no hardcoded slugs).
  const sampleSlugs = activeCoffees.slice(0, 3).map((c) => c.slug);
  if (sampleSlugs.length < 3) fail("need at least 3 active coffees for tasteName threshold check");
  const sampleAnswers = sampleSlugs.map((slug, idx) => {
    const roast = bySlug.get(slug).roasts[0];
    return {
      order: `o${idx}`,
      slug,
      at: `2026-08-0${idx + 1}`,
      roast,
      method: roast === "Фильтр" ? "pourover" : "espresso",
      bright: "ok",
      body: "ok"
    };
  });
  const baseSample = baseRegion({ first: [sampleSlugs[0]] }, payload);
  if (!tasteName(replay(baseSample, sampleAnswers, payload), payload).named ||
      tasteName(replay(baseSample, sampleAnswers.slice(0, 2), payload), payload).named) {
    fail("tasteName threshold");
  }

  return { data: payload, checked };
}

if (isMain(import.meta.url)) {
  const { data, checked } = build();
  writeJsonIfChanged(OUT_PATH, data, 0);
  console.log(`src/data/feedback.json: ${data.coffees.length} coffees, ${checked} answers checked`);
}
