// Build src/data/quiz.json and exhaustively verify every quiz answer combination.
import { isMain, readJson, writeJsonIfChanged } from "./lib.mjs";
import { familyMatrix } from "../src/scripts/taste.js";
import { result } from "../src/scripts/quiz.js";

const OUT_PATH = "src/data/quiz.json";
const MOVE_IDS = ["softer", "brighter", "denser", "lighter", "unusual", "classic"];

const fail = (msg) => {
  throw new Error(`build/quiz.mjs: ${msg}`);
};

/** Build quiz payload and verify all answer sets (including top-pick sold-out fallback). */
export function build({
  config = readJson("data/quiz.json"),
  choose = readJson("src/data/choose.json"),
  taste = readJson("src/data/taste.json"),
  products = readJson("src/data/products.json").products,
  flavours = readJson("data/flavours.json"),
  site = readJson("data/site.json")
} = {}) {
  if (/"q"\s*:|Оценка Q/.test(JSON.stringify(config.region) + JSON.stringify(config.alternatives))) {
    fail("rule reads «Оценка Q»");
  }

  const productBySlug = new Map(products.map((p) => [p.slug, p]));
  const tasteBySlug = new Map(taste.coffees.map((c) => [c.slug, c]));

  const coffees = choose.coffees.map((coffee) => {
    const modelEntry = tasteBySlug.get(coffee.slug);
    const product = productBySlug.get(coffee.slug);
    const smallPack = product.weights.find((w) => w.grams === 50);
    const next = Object.fromEntries(
      (modelEntry.next?.moves || [])
        .filter((m) => MOVE_IDS.includes(m.id) && !m.extra)
        .map((m) => [m.id, m.slug])
    );
    const dirs = Object.fromEntries(
      MOVE_IDS.map((dirId) => [dirId, (modelEntry.directions[dirId]?.ranked || []).map((r) => r.slug)])
    );
    const notes = product.descriptors.map((descriptor) => {
      const mapping = flavours.descriptors[descriptor];
      const families = !mapping ? [] : typeof mapping === "string" ? [mapping] : Object.keys(mapping);
      return { d: descriptor, f: families };
    });

    return {
      slug: coffee.slug,
      name: coffee.name,
      i: coffee.i,
      out: coffee.out,
      decaf: coffee.decaf,
      line: coffee.line,
      short: product.short,
      descriptors: product.descriptors,
      milk: coffee.use.includes("Молочные напитки"),
      chips: coffee.chips,
      axes: coffee.axes,
      tastes: coffee.tastes,
      region: coffee.region,
      map: coffee.map,
      roasts: coffee.roasts,
      omni: !!coffee.omni,
      robusta: !!modelEntry.robusta,
      coded: coffee.coded,
      position: coffee.position,
      flavour: modelEntry.flavour,
      notes,
      methods: coffee.methods,
      next,
      dirs,
      small: smallPack ? { label: smallPack.label, price: smallPack.price } : null
    };
  });

  const steps = config.steps.map((step) =>
    step.methods
      ? {
          id: step.id,
          ask: step.ask,
          hint: step.hint,
          options: [...choose.methods.map((m) => ({ id: m.id, ru: m.ru, roast: m.roast })), ...step.extra]
        }
      : { id: step.id, ask: step.ask, hint: step.hint, options: step.options }
  );

  const anchors = Object.fromEntries(
    taste.anchors.drinks.map((drink) => [
      drink.name,
      { center: drink.center, spread: drink.spread, flavour: drink.flavour, coffees: drink.coffees }
    ])
  );

  for (const [id, rule] of Object.entries(config.region.now)) {
    const names = [rule.anchor, rule.milkAnchor, ...Object.values(rule.methodAnchor || {})].filter(Boolean);
    for (const name of names) {
      if (!rule.start && !anchors[name]) fail(`now.${id}: missing anchor ${name}`);
    }
  }
  for (const opt of config.steps.find((s) => s.id === "taste").options) {
    if (!config.region.taste[opt.id]) fail(`taste.${opt.id} missing rule`);
  }

  const data = {
    steps,
    b2b: config.b2b,
    title: config.title,
    lead: config.lead,
    words: config.words,
    rules: config.region,
    alternatives: config.alternatives,
    anchors,
    S: familyMatrix(flavours.families, flavours.similarity),
    map: { axes: choose.map.axes },
    dist: choose.dist,
    coffees
  };

  const optionIds = (stepId) => steps.find((s) => s.id === stepId).options.map((o) => o.id);
  const allCombos = [];
  for (const method of optionIds("method")) {
    for (const milk of optionIds("milk")) {
      for (const now of optionIds("now")) {
        for (const tasteOpt of optionIds("taste")) {
          allCombos.push({ method, milk, now, taste: tasteOpt });
        }
      }
    }
  }

  const methodById = new Map(choose.methods.map((m) => [m.id, m]));
  const coffeeBySlug = new Map(coffees.map((c) => [c.slug, c]));
  const unavailable = new Set(site.shop.unavailable);

  function verifyResult(answers, outcome, outSet) {
    const key = Object.values(answers).join(".");
    if (outcome.picks.length !== 3 || new Set(outcome.picks.map((p) => p.slug)).size !== 3) {
      fail(`${key}: bad picks`);
    }
    const pickedCoffees = outcome.picks.map((p) => coffeeBySlug.get(p.slug));
    for (const pick of outcome.picks) {
      const product = productBySlug.get(pick.slug);
      const method = methodById.get(answers.method);
      const modelEntry = tasteBySlug.get(pick.slug);
      const coffee = coffeeBySlug.get(pick.slug);
      if (outSet.has(pick.slug) || modelEntry.decaf || /декаф|decaf/i.test(product.name)) {
        fail(`${key}: invalid pick ${pick.slug}`);
      }
      if (method && method.roast !== "any" && !coffee.omni && !product.roasts.some((r) => r.use === method.roast)) {
        fail(`${key}: wrong roast ${pick.slug}`);
      }
      if (
        pick.set &&
        ((pick.set.roast && !product.roasts.some((r) => r.use === pick.set.roast)) || !product.grind.includes(pick.set.grind))
      ) {
        fail(`${key}: bad set ${pick.slug}`);
      }
      const copyBits = [...pick.why, pick.taste, pick.but || "x", pick.set?.text || "x"];
      if (copyBits.some((w) => !w || /undefined|null|NaN/.test(w))) {
        fail(`${key}: broken word ${pick.slug}`);
      }
    }
    for (let i = 0; i < 3; i++) {
      for (let j = i + 1; j < 3; j++) {
        if (data.dist[pickedCoffees[i].i][pickedCoffees[j].i] < 0.4) fail(`${key}: near twins`);
      }
    }
    if (outcome.mode === "spread" && new Set(outcome.picks.map((p) => p.label)).size !== 3) {
      fail(`${key}: duplicate spread label`);
    }
    const first = pickedCoffees[0];
    const matchesCatalogue = outcome.catalogue.params.every(([k, v]) =>
      k === "method" ? first.methods[v].ok : k === "chip" ? first.chips.includes(v) : first.axes[k] === v
    );
    if (!matchesCatalogue) fail(`${key}: catalogue misses first`);
    if (/кислинк|мягче, чем|классичнее|необычнее/.test(outcome.picks[0].but || "") && /выбрали|хотите/.test(outcome.summary[0])) {
      fail(`${key}: summary contradicts first`);
    }
  }

  const pickCounts = new Map();
  for (const combo of allCombos) {
    const outcome = result(combo, data);
    verifyResult(combo, outcome, unavailable);
    for (const pick of outcome.picks) {
      pickCounts.set(pick.slug, (pickCounts.get(pick.slug) || 0) + 1);
    }
  }

  // Verify resilience when the most frequently picked coffee sells out.
  const mostPicked = [...pickCounts].sort((a, b) => b[1] - a[1])[0][0];
  const soldOutData = { ...data, coffees: coffees.map((c) => (c.slug === mostPicked ? { ...c, out: true } : c)) };
  const soldOutSet = new Set([...unavailable, mostPicked]);
  for (const combo of allCombos) {
    verifyResult(combo, result(combo, soldOutData), soldOutSet);
  }

  return {
    data: { generated: "build/quiz.mjs", ...data },
    checked: allCombos.length
  };
}

if (isMain(import.meta.url)) {
  const { data, checked } = build();
  writeJsonIfChanged(OUT_PATH, data, 0);
  console.log(`src/data/quiz.json: ${checked} answer sets checked`);
}
