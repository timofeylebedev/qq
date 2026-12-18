// Build src/data/taste.json: coffee taste positions, directions, "what to take next", and drink anchors.
import { isMain, PROCESS_PATTERNS, processCodes, readJson, readText, stripNotes, writeJsonIfChanged } from "./lib.mjs";
import { parseCsv, build as buildProducts } from "./data.mjs";
import { WEIGHTS, AXES, familyMatrix, distance } from "../src/scripts/taste.js";
import { cap, and } from "../src/scripts/util.js";

const OUT_PATH = "src/data/taste.json";

export const RULES = {
  step: 0.45,
  overshoot: 0.4,
  far: 1.6,
  neighbours: 5,
  milkBonus: 0.25,
  lift: 0.2,
  unusualLift: { experimental: 0.3, wetHull: 0.2, excelsa: 0.2, robusta: -0.1, families: 0.1 },
  swap: 0.3,
  unusualFrom: 2,
  softerBody: 1,
  softerWild: 0.5,
  roastGap: 0.35
};

export const DIRECTIONS = [
  { id: "brighter", axis: "bright", sign: 1, ru: "Ярче" },
  { id: "softer", axis: "bright", sign: -1, ru: "Мягче" },
  { id: "denser", axis: "body", sign: 1, ru: "Плотнее" },
  { id: "lighter", axis: "body", sign: -1, ru: "Легче" },
  { id: "unusual", axis: "unusual", sign: 1, ru: "Необычнее" },
  { id: "classic", axis: "unusual", sign: -1, ru: "Классичнее" }
];

const AXIS_INFO = {
  bright: ["acidity", "кислотность"],
  body: ["density", "плотность"],
  unusual: ["ferment", "фермент"],
  sweet: ["sweetness", "сладость"]
};

const EXPERIMENTAL_CODES = new Set(["semi-anaerobic", "anaerobic", "culturing"]);
const PROCESS_RU = Object.fromEntries(PROCESS_PATTERNS.map((p) => [p.code, p.ru]));
const DIRECTION_BY_ID = new Map(DIRECTIONS.map((dir) => [dir.id, dir]));

const normalizeName = (text) =>
  stripNotes(text)
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[-–—.,()«»"'/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function parseLots(greenText) {
  return stripNotes(greenText)
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const dash = part.lastIndexOf("—");
      const sharePart = dash < 0 ? "" : part.slice(dash + 1);
      return {
        lot: normalizeName(dash < 0 ? part : part.slice(0, dash)),
        share: parseInt(sharePart, 10) || 100,
        decaf: /декаф|decaf/i.test(sharePart)
      };
    });
}

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0)
      );
    }
  }
  return dp[a.length][b.length];
}

function sameGreenCoffee(left, right) {
  const lotsA = parseLots(left).sort((p, q) => p.lot.localeCompare(q.lot));
  const lotsB = parseLots(right).sort((p, q) => p.lot.localeCompare(q.lot));
  return (
    lotsA.length > 0 &&
    lotsA.length === lotsB.length &&
    lotsA.every((lotA, idx) => lotA.share === lotsB[idx].share && levenshtein(lotA.lot, lotsB[idx].lot) <= 2)
  );
}

function isNamePrefix(a, b) {
  const normA = normalizeName(a);
  const normB = normalizeName(b);
  return normA !== normB && (normA.startsWith(normB + " ") || normB.startsWith(normA + " "));
}

const formatNum = (value) => String(+(+value).toFixed(1)).replace(".", ",");

function processProfile(codes) {
  if (codes.includes("wet-hull")) return { wethull: 1 };
  if (codes.includes("honey") || codes.includes("culturing")) return { washed: 0.5, natural: 0.5 };
  if (codes.includes("natural")) return { natural: 1 };
  if (codes.includes("washed")) return { washed: 1 };
  return null;
}

const stemWord = (word) => word.toLowerCase().replace(/ё/g, "е").slice(0, 5);
const isContentWord = (word) =>
  word.length >= 3 && !/^(сушен|сладк|темны|желты|черны|зелен|молоч|красн|ягодн|косто|с$|и$)/i.test(word);

function descriptorStems(coffee) {
  return new Set(coffee.descriptors.flatMap((d) => d.split(/\s+/)).filter(isContentWord).map(stemWord));
}

function formatRoastLabel(roast) {
  if (roast === "Фильтр") return "под фильтр";
  if (roast === "Омни") return "омни";
  return "под эспрессо";
}

/** Build the complete coffee taste model and verify all model invariants. */
export function model({
  rows = parseCsv(readText("data/products.csv")),
  products = buildProducts({ rows }).products,
  flavours = readJson("data/flavours.json"),
  site = readJson("data/site.json")
} = {}) {
  const familyById = new Map(flavours.families.map((fam) => [fam.id, fam]));
  const similarity = familyMatrix(flavours.families, flavours.similarity);
  const unavailable = new Set(site.shop.unavailable);
  const unmapped = new Set();

  const lean = (profile, key) =>
    Object.entries(profile).reduce((sum, [famId, weight]) => sum + weight * familyById.get(famId)[key], 0);

  function flavourProfile(descriptors) {
    const profile = {};
    for (const descriptor of descriptors) {
      const mapping = flavours.descriptors[descriptor];
      if (!mapping) {
        unmapped.add(descriptor);
        continue;
      }
      const weights = typeof mapping === "string" ? { [mapping]: 1 } : mapping;
      for (const [famId, weight] of Object.entries(weights)) {
        if (!familyById.has(famId)) {
          throw new Error(`flavours.json: «${descriptor}» → unknown family ${famId}`);
        }
        profile[famId] = (profile[famId] || 0) + weight;
      }
    }
    const total = Object.values(profile).reduce((sum, x) => sum + x, 0);
    if (total > 0) {
      for (const famId of Object.keys(profile)) {
        profile[famId] = +(profile[famId] / total).toFixed(3);
      }
    }
    return profile;
  }

  function computePosition(product, row, lotProcess) {
    for (const key of ["acidity", "density", "sweetness", "ferment"]) {
      if (product.taste[key] == null) throw new Error(`taste: ${product.name} has no ${key}`);
    }
    const flavour = flavourProfile(product.descriptors);
    const codes = processCodes(row["Обработка"]);
    const fullText = `${product.short} ${product.about.join(" ")}`;
    const robusta = product.composition.some((c) => /робуст/i.test(c.lot));
    const excelsa = /эксцельс|excelsa/i.test(fullText);
    const liftCfg = RULES.unusualLift;

    const lifts = {
      bright: +(RULES.lift * lean(flavour, "bright")).toFixed(3),
      unusual: +(
        (codes.some((c) => EXPERIMENTAL_CODES.has(c)) ? liftCfg.experimental : 0) +
        (codes.includes("wet-hull") ? liftCfg.wetHull : 0) +
        (excelsa ? liftCfg.excelsa : 0) +
        (robusta ? liftCfg.robusta : 0) +
        liftCfg.families * lean(flavour, "unusual")
      ).toFixed(3)
    };

    let process = processProfile(codes);
    if (product.type === "Смесь") {
      const blended = {};
      let knownShare = 0;
      for (const component of product.composition) {
        const compProcess = lotProcess.get(component.lot.toLowerCase());
        const share = component.share || 0;
        if (!compProcess || !share) continue;
        for (const [key, weight] of Object.entries(compProcess)) {
          blended[key] = (blended[key] || 0) + weight * share;
        }
        knownShare += share;
      }
      process = knownShare
        ? Object.fromEntries(Object.entries(blended).map(([key, val]) => [key, +(val / knownShare).toFixed(3)]))
        : null;
    }

    const decafShare = product.composition.reduce((sum, c) => sum + (c.decaf ? c.share || 0 : 0), 0);
    const decaf = codes.includes("decaf") || /декаф|decaf|лоукаф|lowcaf/i.test(product.name) || decafShare >= 50;

    return {
      bright: +(product.taste.acidity + lifts.bright).toFixed(3),
      body: product.taste.density,
      unusual: +(product.taste.ferment + lifts.unusual).toFixed(3),
      sweet: product.taste.sweetness,
      flavour,
      lifts,
      codes,
      process,
      robusta,
      excelsa,
      decaf
    };
  }

  const rowById = new Map();
  const lotProcess = new Map();
  for (const row of rows) {
    if (row["На сайте"] === "Да" && !rowById.has(row["ID"])) rowById.set(row["ID"], row);
    const components = stripNotes(row["Состав зеленого кофе"])
      .split(";")
      .map((x) => x.trim())
      .filter(Boolean);
    const proc = processProfile(processCodes(row["Обработка"]));
    if (components.length === 1 && proc) {
      const lotKey = components[0].split("—")[0].trim().toLowerCase();
      if (!lotProcess.has(lotKey)) lotProcess.set(lotKey, proc);
    }
  }
  for (const row of rows) {
    if (!rowById.has(row["ID"])) rowById.set(row["ID"], row);
  }

  const coffees = products.map((product) => {
    const row = rowById.get(product.id);
    if (!row) throw new Error(`taste: product "${product.name}" (ID ${product.id}) missing from CSV rows`);
    const green = row["Состав зеленого кофе"];
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      short: product.short,
      line: product.line,
      type: product.type,
      green,
      group: parseLots(green)
        .map((lot) => `${lot.lot}:${lot.share}`)
        .sort()
        .join("+"),
      countries: product.countries,
      roasts: [...new Set(product.roasts.map((r) => r.use))],
      use: product.use,
      descriptors: product.descriptors,
      composition: product.composition,
      coded: { ...product.taste },
      ...computePosition(product, row, lotProcess)
    };
  });

  // Merge groups for coffees sharing identical green lots or prefix-related names (relabels).
  for (const a of coffees) {
    for (const b of coffees) {
      if (a.group !== b.group && (sameGreenCoffee(a.green, b.green) || isNamePrefix(a.name, b.name))) {
        const oldGroup = b.group;
        for (const c of coffees) {
          if (c.group === oldGroup) c.group = a.group;
        }
      }
    }
  }

  const bySlug = new Map(coffees.map((c) => [c.slug, c]));
  const dist = (a, b, opt) => distance(a, b, similarity, opt);
  const isAlternative = (a, b) => a.slug !== b.slug && a.group !== b.group && (a.decaf || !b.decaf);
  const sharesRoast = (a, b) => a.roasts.some((r) => b.roasts.includes(r));

  for (const coffee of coffees) {
    const others = coffees.filter((other) => isAlternative(coffee, other));
    coffee.neighbours = others
      .map((other) => ({ other, d: dist(coffee, other) }))
      .sort((x, y) => x.d - y.d)
      .slice(0, RULES.neighbours)
      .map(({ other, d }) => ({ slug: other.slug, d: +d.toFixed(3), far: d > RULES.far }));

    coffee.directions = {};
    for (const dir of DIRECTIONS) {
      const candidates = others
        .map((other) => {
          const step = dir.sign * (other[dir.axis] - coffee[dir.axis]);
          if (step < RULES.step) return null;
          const rest = dist(coffee, other, { skip: dir.axis });
          const milkAdj = dir.id === "denser" && other.use.includes("Молочные напитки") ? RULES.milkBonus : 0;
          return {
            other,
            rest,
            score: rest + RULES.overshoot * Math.max(0, step - 1) - milkAdj
          };
        })
        .filter(Boolean)
        .sort((x, y) => x.score - y.score);

      coffee.directions[dir.id] = candidates.length
        ? {
            slug: candidates[0].other.slug,
            ranked: candidates.slice(0, 4).map((item) => ({
              slug: item.other.slug,
              score: +item.score.toFixed(3),
              far: item.rest > RULES.far
            }))
          }
        : { edge: true };
    }
  }

  const stemsBySlug = new Map(coffees.map((c) => [c.slug, descriptorStems(c)]));

  function secondaryDiff(from, to, skipAxis) {
    return ["bright", "body", "unusual", "sweet"]
      .filter((key) => key !== skipAxis)
      .map((key) => ({ key, diff: to.coded[AXIS_INFO[key][0]] - from.coded[AXIS_INFO[key][0]] }))
      .filter(({ key, diff }) => (key === "sweet" ? Math.abs(diff) >= 2 : Math.abs(diff) >= 0.5))
      .sort((x, y) => Math.abs(y.diff) * WEIGHTS[y.key] - Math.abs(x.diff) * WEIGHTS[x.key])
      .find((entry) => entry.key !== "sweet");
  }

  function moveLine(from, to, moveId, far = false) {
    const compareAxis = (key) =>
      `${AXIS_INFO[key][1]} ${formatNum(to.coded[AXIS_INFO[key][0]])} вместо ${formatNum(from.coded[AXIS_INFO[key][0]])}`;
    const parts = [];

    if (moveId === "similar") {
      const sameAxes = ["bright", "body"].filter((k) => from.coded[AXIS_INFO[k][0]] === to.coded[AXIS_INFO[k][0]]);
      if (sameAxes.length) {
        parts.push(sameAxes.length === 2 ? "та же кислотность и плотность" : `та же ${AXIS_INFO[sameAxes[0]][1]}`);
      }
      const diff = secondaryDiff(from, to, null);
      if (diff) parts.push(compareAxis(diff.key));
    } else {
      const dir = DIRECTION_BY_ID.get(moveId);
      if (Math.abs(to.coded[AXIS_INFO[dir.axis][0]] - from.coded[AXIS_INFO[dir.axis][0]]) >= 0.5) {
        parts.push(compareAxis(dir.axis));
      } else {
        const more = dir.sign > 0 ? to : from;
        const procLabels = more.codes
          .filter((code) => EXPERIMENTAL_CODES.has(code) || code === "wet-hull")
          .map((code) => PROCESS_RU[code]);
        if (dir.sign > 0) {
          parts.push(
            procLabels.length
              ? `обработка ${and(procLabels)}`
              : more.excelsa
                ? "другой вид кофе, эксцельса"
                : "вкус менее привычный"
          );
        } else {
          parts.push(
            procLabels.length
              ? `без обработки «${and(procLabels)}»`
              : more.excelsa
                ? "арабика, не эксцельса"
                : "вкус привычнее"
          );
        }
      }
      const other = secondaryDiff(from, to, dir.axis);
      if (other) parts.push(compareAxis(other.key));
    }

    const fromLots = new Map(from.composition.map((x) => [normalizeName(x.lot), x]));
    const toLots = new Map(to.composition.map((x) => [normalizeName(x.lot), x]));
    const sharedLotKey = [...toLots.keys()]
      .filter((k) => fromLots.has(k))
      .sort((a, b) => (toLots.get(b).share || 0) - (toLots.get(a).share || 0))[0];
    if (sharedLotKey) {
      const fromShare = fromLots.get(sharedLotKey).share || 100;
      const toShare = toLots.get(sharedLotKey).share || 100;
      if (fromShare < 100 && toShare < 100) parts.push(`в обоих ${toLots.get(sharedLotKey).lot}`);
      else if (fromShare < 100) parts.push(`он есть в этой смеси (${fromShare}%)`);
      else parts.push(`в нём ${toShare}% этого кофе`);
    }

    const hasStemMatch = (target, descriptor) =>
      descriptor.split(/\s+/).some((w) => isContentWord(w) && stemsBySlug.get(target.slug).has(stemWord(w)));
    const matchingDescriptor = (descriptor) => {
      const descStems = new Set(descriptor.split(/\s+/).filter(isContentWord).map(stemWord));
      return to.descriptors.find((cand) => cand.split(/\s+/).some((w) => isContentWord(w) && descStems.has(stemWord(w))));
    };

    const shared = from.descriptors
      .filter((d) => hasStemMatch(to, d))
      .map((d) => {
        const match = matchingDescriptor(d);
        return match && match.length < d.length ? match : d;
      });
    const added = to.descriptors.filter((d) => !hasStemMatch(from, d));
    const lowerAll = (list) => list.map((d) => d.toLowerCase());

    parts.push(
      shared.length
        ? `тоже ${lowerAll(shared).slice(0, 2).join(", ")}${added.length ? `; также добавляются ${lowerAll(added).slice(0, 2).join(", ")}` : ""}`
        : lowerAll(to.descriptors).slice(0, 3).join(", ")
    );

    if (!sharesRoast(from, to)) {
      parts.push(`обжарка только ${to.roasts.map(formatRoastLabel).join(" и ")}`);
    }
    if (from.decaf && !to.decaf) parts.push("с кофеином");
    if (far) parts.push("в остальном заметно другой");

    return cap(parts.join(" · "));
  }

  function moveCandidates(coffee, moveId) {
    const others = coffees.filter((other) => isAlternative(coffee, other) && !unavailable.has(other.slug));
    const roastPenalty = (other) => (sharesRoast(coffee, other) ? 0 : RULES.roastGap);

    if (moveId === "similar") {
      return others
        .map((other) => {
          const d = dist(coffee, other);
          return { other, rest: d, score: d + roastPenalty(other), far: d > RULES.far };
        })
        .sort((x, y) => x.score - y.score);
    }

    const dir = DIRECTION_BY_ID.get(moveId);
    return others
      .map((other) => {
        const step = dir.sign * (other[dir.axis] - coffee[dir.axis]);
        const failsClassic =
          moveId === "classic" && !(other.coded.ferment === 0 && !other.codes.some((code) => EXPERIMENTAL_CODES.has(code)));
        if (failsClassic || step < RULES.step) return null;

        if (
          moveId === "softer" &&
          (other.coded.density - coffee.coded.density > RULES.softerBody ||
            other.unusual - coffee.unusual > RULES.softerWild)
        ) {
          return { other, wild: true };
        }

        const rest = dist(coffee, other, { skip: dir.axis });
        return {
          other,
          rest,
          far: rest > RULES.far,
          score: rest + RULES.overshoot * Math.max(0, step - 1) + roastPenalty(other)
        };
      })
      .filter(Boolean)
      .sort((x, y) => (x.wild ? 1 : 0) - (y.wild ? 1 : 0) || x.score - y.score);
  }

  for (const coffee of coffees) {
    const unusualSide = coffee.coded.ferment >= RULES.unusualFrom ? "classic" : "unusual";
    const otherUnusual = unusualSide === "unusual" ? "classic" : "unusual";
    const usedSlugs = new Map();
    const moves = [];
    const near = moveCandidates(coffee, "similar");
    const similar = near.find((cand) => !cand.far);

    const addMove = (slug, entry) => {
      usedSlugs.set(slug, moves.length);
      moves.push({ slug, ...entry });
    };

    if (similar) {
      addMove(similar.other.slug, { id: "similar", label: "Похожий", line: moveLine(coffee, similar.other, "similar") });
    } else {
      moves.push({ id: "similar", label: "Похожий", edge: true });
    }

    const takenFallbacks = new Set([unusualSide]);
    for (const primaryId of ["softer", "brighter", unusualSide]) {
      let moveId = primaryId;
      let candidates = moveCandidates(coffee, moveId).filter((x) => !x.wild);

      if (!candidates.length) {
        for (const fallbackId of ["lighter", "denser", otherUnusual, "similar2"]) {
          if (takenFallbacks.has(fallbackId)) continue;
          const fbDir = DIRECTION_BY_ID.get(fallbackId);
          if (fbDir && moves.some((m) => m.slug && fbDir.sign * (bySlug.get(m.slug)[fbDir.axis] - coffee[fbDir.axis]) >= RULES.step)) {
            continue;
          }
          const pool = fallbackId === "similar2" ? near.slice(1) : moveCandidates(coffee, fallbackId);
          const valid = pool.filter((x) => !x.wild && !x.far && !usedSlugs.has(x.other.slug));
          if (valid.length) {
            moveId = fallbackId;
            candidates = valid;
            break;
          }
        }
        if (moveId === primaryId) {
          moves.push({ id: moveId, label: DIRECTION_BY_ID.get(moveId).ru, edge: true });
          continue;
        }
        takenFallbacks.add(moveId);
      }

      const label = moveId === "similar2" ? "Тоже похожий" : DIRECTION_BY_ID.get(moveId).ru;
      let pick = candidates[0];

      if (usedSlugs.has(pick.other.slug)) {
        const alternate = candidates.find((cand) => !usedSlugs.has(cand.other.slug));
        if (alternate && !alternate.far && alternate.score <= pick.score + RULES.swap) {
          pick = alternate;
        } else {
          const existing = moves[usedSlugs.get(pick.other.slug)];
          const reasonHead = moveLine(coffee, pick.other, moveId).split(" · ")[0];
          if (!existing.line.toLowerCase().includes(reasonHead.toLowerCase())) {
            const [firstPart, ...restParts] = existing.line.split(" · ");
            existing.line = [firstPart, reasonHead.toLowerCase(), ...restParts].join(" · ");
          }
          existing.also = [...(existing.also || []), { id: moveId, label }];
          moves.push({ id: moveId, label, sharedWith: existing.id });
          continue;
        }
      }

      addMove(pick.other.slug, {
        id: moveId,
        label,
        far: pick.far,
        line: moveLine(coffee, pick.other, moveId === "similar2" ? "similar" : moveId, pick.far)
      });
    }

    const cardCount = () => moves.filter((m) => m.slug).length;
    for (const extraId of ["lighter", "denser", otherUnusual]) {
      if (cardCount() >= 6 || takenFallbacks.has(extraId) || moves.some((m) => m.id === extraId)) continue;
      const pick = moveCandidates(coffee, extraId).find((x) => !x.wild && !x.far && !usedSlugs.has(x.other.slug));
      if (pick) {
        addMove(pick.other.slug, {
          id: extraId,
          label: DIRECTION_BY_ID.get(extraId).ru,
          line: moveLine(coffee, pick.other, extraId),
          extra: true
        });
      }
    }

    for (const allowFar of [false, true]) {
      for (const cand of near) {
        if (cardCount() >= 6 || ((cand.wild || cand.far) && !allowFar) || usedSlugs.has(cand.other.slug)) continue;
        const far = !!(cand.far || cand.wild);
        addMove(cand.other.slug, {
          id: "similar2",
          label: far ? "Ещё по вкусу" : "Тоже похожий",
          far,
          line: moveLine(coffee, cand.other, "similar", far),
          extra: true
        });
      }
    }

    if (!near.length) throw new Error(`taste model: no available alternative for ${coffee.name}`);
    const closest = near.reduce((best, cand) => (cand.rest < best.rest ? cand : best), near[0]);
    const nearest = {
      slug: closest.other.slug,
      far: closest.far,
      line: moveLine(coffee, closest.other, "similar", closest.far)
    };
    const joinsLead = (m) =>
      m.slug === nearest.slug ||
      m.sharedWith === "similar" ||
      (m.sharedWith && moves.find((x) => x.id === m.sharedWith)?.slug === nearest.slug);

    coffee.next = {
      moves,
      nearest,
      soldOut: {
        lead: nearest,
        moves: moves
          .filter((m) => m.id !== "similar")
          .map((m) => (joinsLead(m) ? { id: m.id, label: m.label, joinsLead: true } : m))
      }
    };
  }

  function regionOf(group) {
    if (!group.length) throw new Error("taste model: drink anchor has zero matching coffees");
    const center = Object.fromEntries(
      AXES.map((axis) => [axis, +(group.reduce((sum, c) => sum + c[axis], 0) / group.length).toFixed(2)])
    );
    const spread = Object.fromEntries(
      AXES.map((axis) => {
        const variance = group.reduce((sum, c) => sum + (c[axis] - center[axis]) ** 2, 0) / group.length;
        return [axis, +Math.max(0.75, Math.sqrt(variance)).toFixed(2)];
      })
    );
    return { center, spread, coffees: group.map((c) => c.slug) };
  }

  const anchors = {
    drinks: [
      { name: "капучино, латте", ...regionOf(coffees.filter((c) => c.use.includes("Молочные напитки"))) },
      { name: "эспрессо", ...regionOf(coffees.filter((c) => c.use.includes("Основной эспрессо"))) },
      { name: "фильтр, воронка", ...regionOf(coffees.filter((c) => c.use.some((u) => /Фильтр|Ручное/.test(u)))) },
      {
        name: "пачка из супермаркета",
        center: { bright: 1, body: 4.5, unusual: -0.1 },
        spread: { bright: 0.75, body: 0.75, unusual: 0.75 },
        flavour: { cocoa: 0.5, nutty: 0.4, spice: 0.1 },
        coffees: coffees.filter((c) => c.robusta).map((c) => c.slug)
      }
    ]
  };

  // Validate model invariants
  const fail = (msg) => {
    throw new Error("taste model: " + msg);
  };
  for (const a of coffees) {
    const hasDecafHint =
      /декаф|decaf/i.test(a.name + a.codes.join(" ")) ||
      parseLots(a.green).reduce((sum, lot) => sum + (lot.decaf ? lot.share : 0), 0) >= 50;
    if (hasDecafHint && !a.decaf) fail(`${a.name} not decaf`);
    if (["bright", "body", "unusual", "sweet"].some((k) => !Number.isFinite(a[k])) || Math.abs(a.lifts.bright) > RULES.lift + 1e-9) {
      fail(`${a.name}: invalid axes`);
    }
    for (const b of coffees) {
      if (
        (a !== b && a.group !== b.group && (isNamePrefix(a.name, b.name) || sameGreenCoffee(a.green, b.green))) ||
        Math.abs(dist(a, b) - dist(b, a)) > 1e-9
      ) {
        fail(`${a.name}/${b.name}: group or symmetry`);
      }
    }
    if (a.neighbours.some((n) => {
      const b = bySlug.get(n.slug);
      return !b || b.group === a.group || (b.decaf && !a.decaf);
    })) {
      fail(`${a.name}: bad neighbour`);
    }
    for (const dir of DIRECTIONS) {
      const target = a.directions[dir.id];
      const b = !target.edge && bySlug.get(target.slug);
      if (b && (b.group === a.group || (b.decaf && !a.decaf) || dir.sign * (b[dir.axis] - a[dir.axis]) < RULES.step)) {
        fail(`${a.name} → ${dir.id}`);
      }
    }
    const moveSlugs = a.next.moves.filter((m) => m.slug).map((m) => m.slug);
    if (
      new Set(moveSlugs).size !== moveSlugs.length ||
      [...moveSlugs, a.next.nearest.slug].some((slug) => {
        const b = bySlug.get(slug);
        return unavailable.has(slug) || b.group === a.group || (b.decaf && !a.decaf);
      })
    ) {
      fail(`${a.name}: invalid next`);
    }
    for (const m of a.next.moves) {
      if (!m.slug) continue;
      const dir = DIRECTION_BY_ID.get(m.id);
      if (dir && dir.sign * (bySlug.get(m.slug)[dir.axis] - a[dir.axis]) < RULES.step) {
        fail(`${a.name} → block ${m.id}`);
      }
    }
  }

  return {
    generated: "build/taste.mjs",
    coffees: coffees.map(
      ({
        id, slug, name, short, line, type, group, countries, roasts, use, descriptors, coded,
        bright, body, unusual, sweet, flavour, codes, process, robusta, excelsa, decaf,
        neighbours, directions, next
      }) => ({
        id,
        slug,
        name,
        short,
        line,
        type,
        group,
        countries,
        roasts,
        use,
        descriptors,
        coded,
        position: { bright, body, unusual, sweet },
        flavour,
        process,
        processing: codes,
        robusta,
        excelsa,
        decaf,
        neighbours,
        directions,
        next
      })
    ),
    anchors,
    unmapped: [...unmapped]
  };
}

if (isMain(import.meta.url)) {
  const result = model();
  writeJsonIfChanged(OUT_PATH, result);
  if (result.unmapped.length) {
    console.warn(`build/taste.mjs: unmapped descriptors: ${result.unmapped.join(", ")}`);
  }
  console.log(`src/data/taste.json: ${result.coffees.length} coffees`);
}
