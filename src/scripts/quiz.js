// Quiz scoring and pick selection shared by build/quiz.mjs and scripts/quizpage.js.
import { fit, START, AXES } from "./taste.js";
import { clamp, cap, and, area as mapArea, tasteWords } from "./util.js";

const STEP = 0.45;
const CONTRARY_RE = /кислинк|мягче, чем|классичнее|необычнее/;
const MOVE_AXIS = {
  softer: "bright",
  brighter: "bright",
  denser: "body",
  lighter: "body",
  unusual: "unusual",
  classic: "classic"
};

/** Shared directional move guards between a source coffee and a candidate. */
export const MOVE_GUARDS = {
  softer: (from, to, step = STEP) =>
    to.position.bright - from.position.bright <= -step &&
    to.position.body - from.position.body <= 1 &&
    to.position.unusual - from.position.unusual <= 0.5,
  brighter: (from, to, step = STEP) => to.position.bright - from.position.bright >= step,
  denser: (from, to, step = STEP) => to.position.body - from.position.body >= step,
  lighter: (from, to, step = STEP) => to.position.body - from.position.body <= -step,
  unusual: (from, to, step = STEP) =>
    to.position.unusual - from.position.unusual >= step && to.position.unusual >= 0.9,
  classic: (from, to, step = STEP) =>
    from.position.unusual - to.position.unusual >= step &&
    to.coded.ferment === 0 &&
    to.position.unusual < 0.3
};

function staysNearOtherAxes(from, to, ownAxis) {
  const brightAndBodyOk = ["bright", "body"].every(
    (axis) => axis === ownAxis || Math.abs(to.position[axis] - from.position[axis]) <= 1.1
  );
  const unusualOk =
    ownAxis === "unusual" || ownAxis === "classic" || to.position.unusual - from.position.unusual <= 0.6;
  return brightAndBodyOk && unusualOk;
}

/** Map quiz answers to a visitor taste region (center, spread, optional flavour profile). */
export function regionOf(answers, data) {
  const rules = data.rules;
  const nowRule = rules.now[answers.now] || rules.now.none;
  let center;
  let spread;
  let flavour = null;

  if (nowRule.start || !answers.now) {
    center = { ...START.center };
    spread = { ...START.spread };
  } else {
    const methodRoast = data.steps[0].options.find((opt) => opt.id === answers.method)?.roast;
    const anchorName =
      (answers.milk === "yes" && nowRule.milkAnchor) ||
      (methodRoast && nowRule.methodAnchor?.[methodRoast]) ||
      nowRule.anchor;
    const anchor = data.anchors[anchorName];
    center = { ...anchor.center };
    spread = { ...nowRule.spread };
  }

  const tasteRule = rules.taste[answers.taste];
  if (tasteRule && !tasteRule.spread) {
    center.bright += tasteRule.weight * (tasteRule.bright - center.bright);
    center.unusual += tasteRule.weight * (tasteRule.unusual - center.unusual);
    spread.bright = tasteRule.brightSpread;
    spread.unusual = tasteRule.unusualSpread;
    flavour = tasteRule.flavour;
  }

  const milkRule = rules.milk[answers.milk] || rules.milk.no;
  center.bright = clamp(center.bright + milkRule.bright, 1, 4.6);
  center.body = clamp(center.body + milkRule.body + (rules.method?.[answers.method] || 0), 2, 5);
  center.unusual = clamp(center.unusual, 0, 3.3);

  for (const axis of AXES) {
    center[axis] = +center[axis].toFixed(3);
    spread[axis] = +spread[axis].toFixed(3);
  }
  return { center, spread, ...(flavour ? { flavour } : {}) };
}

/** Whether a coffee is eligible for a visitor's quiz method (in stock, caffeinated, matching roast). */
export function eligible(coffee, answers) {
  return (
    !coffee.out &&
    !coffee.decaf &&
    (!answers.method || answers.method === "none" || !!coffee.methods[answers.method]?.ok)
  );
}

/** Compute the 3 quiz picks, explanations, taste region, and matching catalogue query. */
export function result(answers, data, { form = null, only = null } = {}) {
  const words = data.words;
  const region = regionOf(answers, data);
  const pool = data.coffees.filter((coffee) => eligible(coffee, answers) && (!only || only(coffee)));
  if (!pool.length) {
    return {
      mode: "pick",
      region,
      area: mapArea(region, data.map.axes),
      summary: [],
      picks: [],
      catalogue: { params: [], n: 0 }
    };
  }

  const milkRule = data.rules.milk[answers.milk] || data.rules.milk.no;
  const cost = new Map(
    pool.map((coffee) => [
      coffee,
      fit(region, { ...coffee.position, flavour: coffee.flavour }, data.S) + (coffee.milk ? 0 : milkRule.untagged)
    ])
  );

  const isSpread = form ? form === "spread" : !answers.taste || !!data.rules.taste[answers.taste]?.spread;
  if (isSpread) {
    for (const coffee of pool) {
      if (!coffee.small) cost.set(coffee, cost.get(coffee) + 0.15);
    }
  }

  const byCost = [...pool].sort((a, b) => cost.get(a) - cost.get(b) || a.i - b.i);
  const dist = (a, b) => data.dist[a.i][b.i];
  let picks;

  if (isSpread) {
    const spreadCfg = data.alternatives.spread;
    const slots =
      answers.milk === "yes" || spreadCfg.fullMethods.includes(answers.method) ? spreadCfg.full : spreadCfg.plain;
    const matchesSlot = {
      soft: (c) => c.coded.acidity <= 2,
      mid: (c) => c.coded.acidity > 2 && c.coded.acidity < 3.5 && (slots !== spreadCfg.full || c.coded.density < 4),
      bright: (c) => c.coded.acidity >= 3.5,
      dense: (c) => c.coded.density >= 4
    };
    const bestCost = cost.get(byCost[0]);
    const chosen = [];
    const wellSeparated = (c) => chosen.every((g) => g.region !== c.region && dist(g, c) >= 0.8);

    for (const slot of slots) {
      const candidate = byCost.find(
        (c) => !chosen.includes(c) && matchesSlot[slot](c) && cost.get(c) <= bestCost + 1 && wellSeparated(c)
      );
      if (candidate) chosen.push(candidate);
    }
    if (!chosen.includes(byCost[0]) && chosen.length === 3) {
      const worst = chosen.reduce((max, c) => (cost.get(c) > cost.get(max) ? c : max));
      chosen.splice(chosen.indexOf(worst), 1, byCost[0]);
    }
    for (const strict of [true, false]) {
      for (const candidate of byCost) {
        if (chosen.length >= 3) break;
        if (chosen.includes(candidate)) continue;
        const ok = strict ? wellSeparated(candidate) : chosen.every((g) => dist(g, candidate) >= 0.5);
        if (ok) chosen.push(candidate);
      }
    }

    picks = chosen
      .sort((a, b) => a.position.bright - b.position.bright || a.position.body - b.position.body)
      .map((coffee) => ({ c: coffee, role: "spread", label: words.regions[coffee.region][0] }));
  } else {
    const first = byCost[0];
    picks = [{ c: first, role: "first", label: words.moves.first }];
    const milkKey = `${answers.taste}-milk`;
    const desiredMoves = [
      ...(data.alternatives[milkKey] && answers.milk === "yes"
        ? data.alternatives[milkKey]
        : data.alternatives[answers.taste] || []),
      ...data.alternatives.fallback
    ];
    const tried = new Set();

    for (let moveId of desiredMoves) {
      if (picks.length === 3) break;
      if (moveId === "body") moveId = first.position.body <= 3.4 ? "denser" : "lighter";
      if (tried.has(moveId)) continue;
      tried.add(moveId);

      let candidates = byCost.filter(
        (c) =>
          c !== first &&
          !picks.some((p) => p.c === c || dist(p.c, c) < 0.6) &&
          MOVE_GUARDS[moveId](first, c) &&
          staysNearOtherAxes(first, c, MOVE_AXIS[moveId]) &&
          cost.get(c) <= cost.get(first) + 1.5
      );
      if (answers.milk === "yes" && !["bright", "wild"].includes(answers.taste)) {
        candidates = candidates.filter((c) => c.milk);
      } else if (
        answers.milk === "yes" &&
        ["classic", "softer", "denser"].includes(moveId) &&
        candidates.some((c) => c.milk)
      ) {
        candidates = candidates.filter((c) => c.milk);
      }
      if (!candidates.length) continue;

      const best = candidates[0];
      const preferred = [first.next[moveId], ...(first.dirs[moveId] || [])]
        .map((slug) => candidates.find((c) => c.slug === slug))
        .find(Boolean);
      const usePreferred = preferred && cost.get(preferred) <= cost.get(best) + 0.25;
      picks.push({
        c: usePreferred ? preferred : best,
        role: moveId,
        label: words.moves[moveId],
        from: usePreferred ? (preferred.slug === first.next[moveId] ? "page" : "model") : "region"
      });
    }

    for (const strict of [true, false]) {
      for (const candidate of byCost) {
        if (picks.length >= 3) break;
        if (picks.some((p) => p.c === candidate)) continue;
        if (!strict || picks.every((p) => dist(p.c, candidate) >= 0.6)) {
          picks.push({ c: candidate, role: "also", label: words.moves.also });
        }
      }
    }
  }

  const formattedPicks = picks.map((pick) => ({
    slug: pick.c.slug,
    role: pick.role,
    label: pick.label,
    ...(pick.from ? { from: pick.from } : {}),
    ...explainPick(pick, answers, region, data)
  }));

  return {
    mode: isSpread ? "spread" : "pick",
    region,
    area: mapArea(region, data.map.axes),
    summary: buildSummary(answers, picks[0].c, isSpread, data, formattedPicks[0]),
    picks: formattedPicks,
    catalogue: catalogue(answers, data, picks[0].c)
  };
}

function roastGrindRecommendation(coffee, answers, words) {
  if (!answers.method || answers.method === "none" || !coffee.methods[answers.method]) {
    const roast = coffee.roasts.includes("Эспрессо") ? "Эспрессо" : coffee.roasts[0];
    return {
      roast,
      grind: "В зернах",
      omni: !!coffee.omni,
      text: `В зёрнах, ${coffee.omni ? "омни-обжарка" : words.roast[roast]} — ${words.grindNote.none}`
    };
  }
  const fitInfo = coffee.methods[answers.method];
  const note = fitInfo.grind === "В зернах" ? words.grindNote[answers.method] : words.grindNote.ground;
  return {
    roast: fitInfo.roast,
    grind: fitInfo.grind,
    omni: fitInfo.omni,
    text: `${fitInfo.omni ? "Омни-обжарка" : cap(words.roast[fitInfo.roast])}, ${words.grind[fitInfo.grind]}${note ? ` — ${note}` : ""}`
  };
}

function explainPick(pick, answers, region, data) {
  const words = data.words;
  const coffee = pick.c;
  const why = [];
  let but = null;

  if (pick.role === "first" || pick.role === "also") {
    const askedTaste = answers.taste && !data.rules.taste[answers.taste]?.spread;
    const gaps = [
      [
        "bright",
        coffee.position.bright - region.center.bright,
        0.9,
        ["мягче, чем вы описали", "кислинка ярче, чем вы описали"]
      ],
      [
        "body",
        coffee.position.body - region.center.body,
        1.1,
        answers.now && answers.now !== "none"
          ? ["легче, чем вы привыкли", "плотнее, чем вы привыкли"]
          : ["легче, чем подсказали ответы", "плотнее, чем подсказали ответы"]
      ],
      [
        "unusual",
        coffee.position.unusual - region.center.unusual,
        1.2,
        ["классичнее, чем вы просили", "необычнее, чем вы просили: с ферментацией"]
      ]
    ]
      .filter(([axis, gap, limit]) => Math.abs(gap) >= limit && (askedTaste || axis === "body"))
      .sort((a, b) => Math.abs(b[1]) / b[2] - Math.abs(a[1]) / a[2]);

    if (gaps.length) {
      const [, gap, , labels] = gaps[0];
      but = `Но ${labels[gap > 0 ? 1 : 0]}.`;
    }

    const tasteFamilies = data.steps
      .find((step) => step.id === "taste")
      ?.options.find((opt) => opt.id === answers.taste)?.families;
    const matchedFlavour = tasteFamilies && coffee.notes.some((n) => n.f.some((f) => tasteFamilies.includes(f)));
    if ((matchedFlavour || (answers.taste === "wild" && coffee.position.unusual >= 1)) && !CONTRARY_RE.test(but || "")) {
      why.push(words.tasteMatch[answers.taste]);
    }
  } else if (pick.role !== "spread") {
    why.push(words.moveWhy[pick.role].replace(/\.$/, ""));
  }

  if ((answers.milk === "yes" || answers.milk === "some") && coffee.milk) why.push(words.milk);
  if (
    answers.now === "shop" &&
    data.anchors["пачка из супермаркета"].coffees.includes(coffee.slug) &&
    pick.role !== "spread"
  ) {
    why.push(words.shop);
  }
  if (!but && answers.milk === "yes" && !coffee.milk) but = `Но ${words.milkNot}.`;

  return {
    why,
    taste: tasteWords(coffee, words),
    but,
    set: roastGrindRecommendation(coffee, answers, words)
  };
}

function buildSummary(answers, first, isSpread, data, card) {
  const words = data.words;
  if (isSpread) return [words.spread];
  const reasons = and(
    [
      (answers.milk === "yes" || answers.milk === "some") && first.milk ? words.because[`milk-${answers.milk}`] : "",
      answers.now && answers.now !== "none" ? words.because[`now-${answers.now}`] : "",
      CONTRARY_RE.test(card?.but || "") ? "" : words.because[`taste-${answers.taste}`] || ""
    ].filter(Boolean)
  );
  const adj = first.position.unusual >= 1.5 ? words.unusualStart : words.regions[first.region][1];
  const prep = /^с[^аеёиоуыэюя]/.test(adj) ? "со" : "с";
  return [`Начните ${prep} ${adj} кофе${reasons ? `: вы ${reasons}` : ""}.`];
}

/** Narrow catalogue filter query matching the quiz's answers while keeping at least 3 coffees. */
export function catalogue(answers, data, first = null) {
  const tasteFilter = {
    choc: ["acid", "low"],
    bright: ["acid", "high"],
    wild: ["chip", "unusual"]
  }[answers.taste];

  const inStock = data.coffees.filter((c) => !c.out);
  const tests = [];
  if (answers.method && answers.method !== "none") {
    tests.push(["method", answers.method, (c) => !!c.methods[answers.method]?.ok]);
  }
  if (answers.milk === "yes") {
    tests.push(["chip", "milk", (c) => c.chips.includes("milk")]);
  }
  if (tasteFilter) {
    tests.push([
      tasteFilter[0],
      tasteFilter[1],
      tasteFilter[0] === "acid" ? (c) => c.axes.acid === tasteFilter[1] : (c) => c.chips.includes("unusual")
    ]);
  }

  let active = tests;
  const countMatches = (filters) => inStock.filter((c) => filters.every(([, , test]) => test(c))).length;
  while (active.length && (countMatches(active) < 3 || (first && !active.every(([, , test]) => test(first))))) {
    active = active.slice(0, -1);
  }
  return { params: active.map(([k, v]) => [k, v]), n: countMatches(active) };
}

/** Count how many sequential quiz steps have valid answers. */
export function answered(answers, data) {
  let count = 0;
  for (const step of data.steps) {
    if (!answers[step.id] || !step.options.some((opt) => opt.id === answers[step.id])) break;
    count++;
  }
  return count;
}
