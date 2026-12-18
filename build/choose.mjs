// Build src/data/choose.json: methods, chips, taste groups, map coordinates, and pairwise distances.
import { isMain, readJson, writeJsonIfChanged } from "./lib.mjs";
import { methodFit, meets, layout, clearance } from "../src/scripts/choose.js";
import { familyMatrix, distance } from "../src/scripts/taste.js";

const OUT_PATH = "src/data/choose.json";
const MAP_BOX = { x0: 0.5, x1: 5.1, y0: 1.4, y1: 5.6 };
const MAP_SHAPE = { aspect: 1.1, r: 0.042 };
const BODY_BANDS = [
  ["dense", (density) => density >= 4],
  ["mid", (density) => density > 2 && density < 4],
  ["light", (density) => density <= 2]
];

const fail = (msg) => {
  throw new Error(`build/choose.mjs: ${msg}`);
};

/** Build catalog chooser metadata, taste-map coordinates, and distance matrix. */
export function build({
  config = readJson("data/choose.json"),
  products = readJson("src/data/products.json").products,
  taste = readJson("src/data/taste.json"),
  site = readJson("data/site.json"),
  flavours = readJson("data/flavours.json")
} = {}) {
  if (/"q"\s*:|Оценка Q/.test(JSON.stringify(config.chips))) fail("chip reads «Оценка Q»");

  const unavailable = new Set(site.shop.unavailable);
  const tasteBySlug = new Map(taste.coffees.map((c) => [c.slug, c]));
  const productBySlug = new Map(products.map((p) => [p.slug, p]));
  const similarity = familyMatrix(flavours.families, flavours.similarity);

  const coffees = products.map((product) => {
    const modelEntry = tasteBySlug.get(product.slug);
    if (!modelEntry) fail(`${product.slug} not in taste model`);
    return {
      slug: product.slug,
      name: product.name,
      line: product.line,
      type: product.type,
      decaf: !!modelEntry.decaf,
      out: unavailable.has(product.slug),
      omni: !!product.omni,
      countries: product.countries,
      processes: product.processes,
      roasts: product.roasts.map((r) => r.use),
      grind: product.grind,
      use: product.use.filter((u) => u !== "Вторая кофемолка"),
      coded: product.taste,
      position: {
        bright: modelEntry.position.bright,
        body: modelEntry.position.body,
        unusual: modelEntry.position.unusual
      },
      flavour: modelEntry.flavour
    };
  });

  const knownRoasts = new Set(coffees.flatMap((c) => c.roasts));
  const knownGrinds = new Set(coffees.flatMap((c) => c.grind));
  for (const method of config.methods) {
    if (method.roast !== "any" && !knownRoasts.has(method.roast)) {
      fail(`method ${method.id}: unknown roast ${method.roast}`);
    }
    if (method.roast === "any" && !knownRoasts.has(method.prefer)) {
      fail(`method ${method.id}: unknown prefer ${method.prefer}`);
    }
    if (!knownGrinds.has(method.grind)) {
      fail(`method ${method.id}: unknown grind ${method.grind}`);
    }
  }

  for (const coffee of coffees) {
    coffee.methods = Object.fromEntries(config.methods.map((m) => [m.id, methodFit(coffee, m)]));
    coffee.chips = config.chips.filter((chip) => meets(coffee, chip.when)).map((chip) => chip.id);
    coffee.axes = Object.fromEntries(
      config.axes.list.map((axis) => [
        axis.id,
        meets(coffee, axis.low.when) ? "low" : meets(coffee, axis.high.when) ? "high" : ""
      ])
    );
    const matchingLevels = config.acidity
      .filter(
        (level) =>
          (level.min == null || coffee.coded.acidity >= level.min) &&
          (level.max == null || coffee.coded.acidity <= level.max)
      )
      .map((level) => level.id);
    if (matchingLevels.length !== 1) fail(`${coffee.slug}: acidity in ${matchingLevels.length} levels`);
    coffee.acid = matchingLevels[0];
    coffee.tastes = config.flavours.groups
      .filter(
        (group) =>
          group.families.reduce((sum, fam) => sum + (coffee.flavour[fam] || 0), 0) >=
          config.flavours.share - 1e-9
      )
      .map((group) => group.id);
  }

  const placed = layout(
    coffees.map((c) => ({ id: c.slug, x: c.position.bright, y: c.position.body })),
    { ...MAP_BOX, ...MAP_SHAPE }
  );
  const gap = clearance(placed, MAP_SHAPE);
  if (gap < 0.98) fail(`taste map dots overlap (gap ${gap.toFixed(2)})`);

  const coffeeBySlug = new Map(coffees.map((c) => [c.slug, c]));
  for (const pt of placed) {
    const coffee = coffeeBySlug.get(pt.id);
    coffee.map = { u: pt.u, v: pt.v };
    const bodyBand = BODY_BANDS.find(([, test]) => test(coffee.coded.density))[0];
    coffee.region = `${coffee.acid}-${bodyBand}`;
  }

  function computeBandCuts(coordOf, bandOf, order) {
    const spans = order.map((id) => {
      const coords = coffees.filter((c) => bandOf(c) === id).map(coordOf);
      return coords.length ? [Math.min(...coords), Math.max(...coords)] : null;
    });
    const cuts = [0];
    for (let i = 0; i < order.length - 1; i++) {
      const prev = spans[i];
      const next = spans[i + 1];
      if (prev && next && prev[1] >= next[0]) fail(`taste map bands ${order[i]} and ${order[i + 1]} overlap`);
      cuts.push(+(prev && next ? (prev[1] + next[0]) / 2 : (i + 1) / order.length).toFixed(4));
    }
    return [...cuts, 1];
  }

  const acidIds = config.acidity.map((a) => a.id);
  const bodyIds = BODY_BANDS.map(([id]) => id);
  const map = {
    axes: {
      x: { from: "acidity", ru: ["Мягче", "Ярче"], min: MAP_BOX.x0, max: MAP_BOX.x1 },
      y: { from: "density", ru: ["Легче", "Плотнее"], min: MAP_BOX.y0, max: MAP_BOX.y1 }
    },
    ...MAP_SHAPE,
    gap: +gap.toFixed(2),
    cols: computeBandCuts((c) => c.map.u, (c) => c.acid, acidIds),
    colIds: acidIds,
    rows: computeBandCuts((c) => c.map.v, (c) => c.region.split("-")[1], bodyIds),
    rowIds: bodyIds
  };

  for (const coffee of coffees) {
    const [acidId, bodyId] = coffee.region.split("-");
    const colIdx = map.colIds.indexOf(acidId);
    const rowIdx = map.rowIds.indexOf(bodyId);
    if (
      coffee.map.u < map.cols[colIdx] ||
      coffee.map.u > map.cols[colIdx + 1] ||
      coffee.map.v < map.rows[rowIdx] ||
      coffee.map.v > map.rows[rowIdx + 1]
    ) {
      fail(`${coffee.slug} outside region ${coffee.region}`);
    }
  }

  const positionOf = (slug) => {
    const entry = tasteBySlug.get(slug);
    return { ...entry.position, flavour: entry.flavour, process: entry.process };
  };
  const dist = coffees.map((a) => coffees.map((b) => +distance(positionOf(a.slug), positionOf(b.slug), similarity).toFixed(2)));
  coffees.forEach((coffee, idx) => {
    coffee.i = idx;
    delete coffee.flavour;
  });

  const inStock = coffees.filter((c) => !c.out);
  for (const method of config.methods) {
    if (inStock.filter((c) => c.methods[method.id].ok).length < 3) fail(`method ${method.id} < 3 coffees`);
  }
  for (const chip of config.chips) {
    if (!inStock.some((c) => c.chips.includes(chip.id))) fail(`chip ${chip.id} finds nothing`);
  }
  for (const axis of config.axes.list) {
    for (const side of ["low", "high"]) {
      if (inStock.filter((c) => c.axes[axis.id] === side).length < 3) fail(`${axis[side].ru} < 3 coffees`);
    }
  }
  for (const group of config.flavours.groups) {
    if (inStock.filter((c) => c.tastes.includes(group.id)).length < 2) fail(`taste group ${group.id} < 2 coffees`);
  }
  for (const coffee of coffees) {
    if (!coffee.tastes.length && productBySlug.get(coffee.slug).descriptors.length) {
      fail(`${coffee.slug} in no taste group`);
    }
  }

  return {
    generated: "build/choose.mjs",
    methods: config.methods.map(({ survey, ...rest }) => rest),
    chips: config.chips.map(({ id, ru, why }) => ({ id, ru, why })),
    axes: config.axes.list,
    acidity: config.acidity.map(({ id, ru, hint }) => ({ id, ru, hint })),
    tastes: config.flavours.groups.map(({ id, ru }) => ({ id, ru })),
    map,
    coffees,
    dist
  };
}

if (isMain(import.meta.url)) {
  const data = build();
  writeJsonIfChanged(OUT_PATH, data);
  console.log(`src/data/choose.json: ${data.coffees.length} coffees, ${data.methods.length} methods, ${data.chips.length} chips`);
}
