// Post-delivery feedback arithmetic & account view helpers shared by build/feedback.mjs, templates, and browser.
import { update, fit, START, AXES } from "./taste.js";
import { MOVE_GUARDS } from "./quiz.js";
import {
  clamp,
  cap,
  esc,
  and,
  fill,
  word,
  plural,
  MONTHS_IN,
  formatDayUTC,
  area as mapArea,
  tasteWords as formatTasteWords
} from "./util.js";

const DEFAULT_LIMITS = { bright: [0.9, 4.65], body: [2, 5], unusual: [-0.12, 3.52] };
const COFFEE_MAP_CACHE = new WeakMap();

function coffeeMapOf(data) {
  let map = COFFEE_MAP_CACHE.get(data);
  if (!map) {
    map = new Map(data.coffees.map((c) => [c.slug, c]));
    COFFEE_MAP_CACHE.set(data, map);
  }
  return map;
}

const answerKey = (answer) => `${answer.order}/${answer.slug}`;
const sortNewest = (list) =>
  [...list].sort(
    (a, b) => String(b.at || "").localeCompare(String(a.at || "")) || Number(Boolean(a.issue)) - Number(Boolean(b.issue))
  );

function addDaysUTC(iso, days) {
  if (!iso || typeof iso !== "string") return "";
  const ms = Date.parse(iso.slice(0, 10));
  if (Number.isNaN(ms)) return "";
  return new Date(ms + days * 864e5).toISOString().slice(0, 10);
}

export const isTaste = (answer) => !answer.issue && AXES.some((axis) => answer[axis]);
export const area = (region, data) => mapArea(region, data.axes);
export const tasteWords = (coffee, data) => formatTasteWords(coffee, data.quizWords);

/** Compute how strongly a feedback answer moves the visitor's region (0 for non-taste issues, damped for wrong roast). */
export function weightOf(answer, data) {
  if (!isTaste(answer)) return { w: 0, why: answer.issue ? "issue" : "empty" };
  const coffee = coffeeMapOf(data).get(answer.slug);
  const method = data.methods[answer.method];
  const wrongRoast =
    coffee && method && method.roast !== "any" && answer.roast && answer.roast !== method.roast && !coffee.omni;
  return wrongRoast ? { w: data.rules.weights.wrongRoast, why: "roast" } : { w: 1, why: "" };
}

/** Establish the visitor's starting taste region (from quiz, initial orders, or neutral start). */
export function baseRegion({ quiz = null, first = [] } = {}, data) {
  if (quiz?.center) {
    return {
      region: {
        center: { ...quiz.center },
        spread: { ...quiz.spread },
        ...(quiz.flavour ? { flavour: quiz.flavour } : {})
      },
      from: "quiz"
    };
  }
  const bySlug = coffeeMapOf(data);
  const initialCoffees = first.map((slug) => bySlug.get(slug)).filter(Boolean);
  if (!initialCoffees.length) {
    return { region: { center: { ...START.center }, spread: { ...START.spread } }, from: "none" };
  }
  const center = Object.fromEntries(
    AXES.map((axis) => [
      axis,
      +(initialCoffees.reduce((sum, c) => sum + c.position[axis], 0) / initialCoffees.length).toFixed(3)
    ])
  );
  return { region: { center, spread: { ...START.spread } }, from: "orders" };
}

/** Replay chronological feedback answers over a base region, deduplicating edits per order/coffee/kind. */
export function replay(base, answers, data) {
  const latestBySlot = new Map();
  for (const ans of answers) {
    latestBySlot.set(`${answerKey(ans)}/${ans.issue ? "issue" : "taste"}`, ans);
  }
  const chronological = [...latestBySlot.values()].sort((a, b) =>
    String(a.at || "").localeCompare(String(b.at || ""))
  );

  const bySlug = coffeeMapOf(data);
  const limits = data.limits || DEFAULT_LIMITS;
  let region = base.region;
  const steps = [];

  for (const ans of chronological) {
    const { w, why } = weightOf(ans, data);
    const coffee = bySlug.get(ans.slug);
    const before = region;
    if (w > 0 && coffee) {
      const full = update(region, coffee.position, ans);
      const center = { ...region.center };
      const spread = { ...region.spread };
      for (const axis of AXES) {
        const [lo, hi] = limits[axis];
        const prev = region.center[axis];
        center[axis] = +clamp(prev + w * (full.center[axis] - prev), Math.min(lo, prev), Math.max(hi, prev)).toFixed(3);
        spread[axis] = +(region.spread[axis] * (full.spread[axis] / region.spread[axis]) ** w).toFixed(3);
      }
      region = { ...region, center, spread };
    }
    steps.push({ a: ans, w, why, before, after: region });
  }

  return {
    region,
    steps,
    n: steps.filter((step) => step.w > 0).length,
    from: base.from
  };
}

/** Describe which taste axes shifted meaningfully between two regions. */
export function shiftOf(before, after, data, answer = null) {
  const moved = AXES.filter((axis) => !answer || answer[axis] === "less" || answer[axis] === "more")
    .map((axis) => [axis, after.center[axis] - before.center[axis]])
    .filter(([, delta]) => Math.abs(delta) >= 0.12)
    .map(([axis, delta]) => data.words.shift[axis][delta > 0 ? 1 : 0]);
  return and(moved);
}

/** Format the visitor's taste answers into a short Russian phrase. */
export function saidOf(answer, data) {
  const parts = AXES.filter((axis) => answer[axis] && answer[axis] !== "ok").map((axis) =>
    data.rules.axes[axis][answer[axis]].toLowerCase()
  );
  return parts.length ? parts.join(", ") : data.rules.axes.bright.ok.toLowerCase();
}

function similarityCaption(candidate, source, data) {
  const words = data.words.like;
  const same = [];
  const diff = [];
  for (const axis of AXES) {
    const delta = candidate.position[axis] - source.position[axis];
    if (axis === "unusual" && source.position.unusual < 0.9 && candidate.position.unusual < 0.9) continue;
    if (Math.abs(delta) < 0.3) same.push(words.same[axis]);
    else diff.push(words.diff[axis][delta > 0 ? 1 : 0]);
  }
  const head = [same.length ? `${and(same)} ${words.theSame[same.length > 1 ? 1 : 0]}` : "", and(diff)]
    .filter(Boolean)
    .join(", ");
  const notes = candidate.descriptors.length
    ? ` Во вкусе ${candidate.descriptors.map((d) => d.toLowerCase()).join(", ")}.`
    : "";
  const robusta = candidate.robusta ? ` ${data.quizWords.robusta}` : "";
  return `${cap(head)}.${notes}${robusta}`;
}

/** Choose up to 3 next coffees based on replayed feedback state, brewing method, milk, and purchase history. */
export function nextOf(state, data, { method = null, milk = false, bought = [] } = {}) {
  const rules = data.rules.next;
  const words = data.words;
  const bySlug = coffeeMapOf(data);
  const region = state.region;

  const tasted = new Set(state.steps.filter((s) => s.w > 0).map((s) => s.a.slug));
  const boughtSet = new Set(bought);
  const pool = data.coffees.filter((c) => !c.out && !c.decaf && (!method || c.methods[method]?.ok));
  const poolSet = new Set(pool);
  const dist = (a, b) => data.dist[a.i][b.i];

  const costOf = (c) => fit(region, { ...c.position, flavour: c.flavour }, data.S) + (milk && !c.milk ? rules.milkCost : 0);
  const sortByCost = (list) => [...list].sort((a, b) => costOf(a) - costOf(b) || a.i - b.i);

  const fresh = pool.filter((c) => !tasted.has(c.slug) && !boughtSet.has(c.slug));
  const untried = pool.filter((c) => !tasted.has(c.slug));

  const picks = [];
  const addPick = (coffee, role, label, text, extra = {}) => {
    if (coffee && !picks.some((p) => p.c === coffee)) {
      picks.push({ c: coffee, role, label, text, ...extra });
    }
  };
  const isNotTwin = (coffee) => picks.every((p) => dist(p.c, coffee) >= rules.twin);
  const fitCaption = (coffee) =>
    tasteWords(coffee, data) + (region.center.unusual >= 1.4 && coffee.position.unusual < 0.9 ? ` ${words.butClassic}` : "");
  const formatPicks = () =>
    picks.map((p) => ({
      slug: p.c.slug,
      name: p.c.name,
      role: p.role,
      label: p.label,
      text: p.text,
      ...(p.dirs ? { dirs: p.dirs } : {})
    }));

  // Derive bounds and previously liked coffees from the visitor's feedback history.
  const boundsLo = {};
  const boundsHi = {};
  const lastAnswerBySlug = new Map();
  for (const step of state.steps) {
    if (step.w > 0) lastAnswerBySlug.set(step.a.slug, step.a);
  }
  for (const [slug, ans] of lastAnswerBySlug) {
    const coffee = bySlug.get(slug);
    if (!coffee) continue;
    for (const axis of AXES) {
      if (ans[axis] === "more") boundsLo[axis] = Math.max(boundsLo[axis] ?? -9, coffee.position[axis]);
      if (ans[axis] === "less") boundsHi[axis] = Math.min(boundsHi[axis] ?? 9, coffee.position[axis]);
    }
  }
  const withinBounds = (coffee) =>
    AXES.every(
      (axis) =>
        (boundsLo[axis] == null || coffee.position[axis] > boundsLo[axis] + 0.2) &&
        (boundsHi[axis] == null || coffee.position[axis] < boundsHi[axis] - 0.2)
    );

  const likedAgain = sortByCost(
    [...lastAnswerBySlug]
      .filter(([, ans]) => isTaste(ans) && AXES.every((axis) => !ans[axis] || ans[axis] === "ok"))
      .map(([slug]) => bySlug.get(slug))
      .filter((c) => c && poolSet.has(c))
  );

  const hadRobusta = state.steps.some((step) => step.w > 0 && bySlug.get(step.a.slug)?.robusta);
  const isInsideRegion = (c) =>
    Math.abs(c.position.bright - region.center.bright) <= clamp(region.spread.bright, 0.8, 1) &&
    Math.abs(c.position.body - region.center.body) <= clamp(region.spread.body, 0.8, 1) &&
    c.position.unusual - region.center.unusual <= 0.8 &&
    region.center.unusual - c.position.unusual <= 2 &&
    (!c.robusta || hadRobusta);

  function fillFitSlots({ away = () => true, notAgainst = () => true, okNear = () => true, tiers = [0, 1, 2, 3] } = {}) {
    const tierSpecs = [
      [away, true],
      [away, false],
      [notAgainst, true],
      [notAgainst, false]
    ];
    for (const tierIdx of tiers) {
      const [directionOk, requireInside] = tierSpecs[tierIdx];
      for (const candidatePool of [fresh, untried]) {
        while (picks.length < 3) {
          const match = sortByCost(candidatePool).find(
            (c) =>
              !picks.some((p) => p.c === c) &&
              isNotTwin(c) &&
              directionOk(c) &&
              okNear(c) &&
              (!requireInside || isInsideRegion(c)) &&
              (!c.robusta || hadRobusta)
          );
          if (!match) break;
          addPick(match, "fit", words.labels.fit, fitCaption(match));
        }
      }
    }
  }

  const lastTasteStep = [...state.steps].reverse().find((s) => s.w > 0);
  if (!lastTasteStep) {
    fillFitSlots();
    return { mode: "none", lead: words.noTaste, picks: formatPicks() };
  }

  const lastAnswer = lastTasteStep.a;
  const source = bySlug.get(lastAnswer.slug);
  const said = saidOf(lastAnswer, data);
  const wantedAxes = AXES.filter((axis) => lastAnswer[axis] === "less" || lastAnswer[axis] === "more");
  const okAxes = AXES.filter((axis) => lastAnswer[axis] === "ok");

  const addPriorFavourite = () => {
    const fav = likedAgain.find((c) => c !== source && !picks.some((p) => p.c === c));
    if (fav && picks.length < 3) addPick(fav, "again", words.labels.again, `${words.okSaid} ${tasteWords(fav, data)}`);
  };

  const okNear = (c) =>
    AXES.every((axis) => {
      if (lastAnswer[axis] === "less" || lastAnswer[axis] === "more") return true;
      const diff = c.position[axis] - source.position[axis];
      if (axis !== "unusual") return Math.abs(diff) <= 1.1;
      return diff <= 0.6 && diff >= (lastAnswer.unusual === "ok" ? -0.9 : -1.3);
    });

  // Case 1: visitor said "everything was just right"
  if (!wantedAxes.length) {
    if (poolSet.has(source)) {
      addPick(source, "again", words.labels.again, fill(words.marked, { said: cap(said) }));
    }
    const isCloseMatch = (c) =>
      Math.abs(c.position.bright - source.position.bright) <= 0.6 &&
      Math.abs(c.position.body - source.position.body) <= 0.6 &&
      (source.position.unusual < 0.9
        ? c.position.unusual < 0.9
        : c.position.unusual >= 0.9 && Math.abs(c.position.unusual - source.position.unusual) <= 0.6);

    let similar = null;
    for (const candidatePool of [fresh, untried]) {
      if (similar) break;
      similar =
        candidatePool
          .filter((c) => c !== source && isCloseMatch(c) && picks.every((p) => p.c === source || dist(p.c, c) >= rules.twin))
          .sort((a, b) => dist(source, a) - dist(source, b))[0] || null;
    }
    if (similar) addPick(similar, "similar", words.labels.similar, similarityCaption(similar, source, data));
    else addPriorFavourite();

    fillFitSlots({ okNear });
    if (!picks.length) {
      for (const candidatePool of [fresh, untried]) {
        for (const c of sortByCost(candidatePool)) {
          if (picks.length < 3 && c !== source && !picks.some((p) => p.c === c) && isNotTwin(c) && (!c.robusta || hadRobusta)) {
            addPick(c, "method", words.labels.method, fitCaption(c));
          }
        }
      }
    }
    const suffix = !poolSet.has(source) ? words.againNot : similar ? words.again : words.againOnly;
    return {
      mode: "again",
      lead: `${fill(words.marked, { said: cap(said) })} ${suffix}`,
      picks: formatPicks()
    };
  }

  // Case 2: visitor asked for a directional move
  const dirOf = (axis) => data.rules.axes[axis].move[lastAnswer[axis]];
  const away = (c) =>
    wantedAxes.every((axis) =>
      lastAnswer[axis] === "less"
        ? c.position[axis] < source.position[axis] - 0.2
        : c.position[axis] > source.position[axis] + 0.2
    );
  const notAgainstBase = (c) =>
    wantedAxes.every((axis) =>
      lastAnswer[axis] === "less"
        ? c.position[axis] <= source.position[axis] + 0.25
        : c.position[axis] >= source.position[axis] - 0.25
    );

  const stepsOk = (c, axes) => axes.every((axis) => MOVE_GUARDS[dirOf(axis)](source, c, rules.step));

  const keepsOtherAxes = (c, movingAxes) =>
    AXES.every((axis) => {
      if (movingAxes.includes(axis)) return true;
      const diff = c.position[axis] - source.position[axis];
      if (wantedAxes.includes(axis)) return lastAnswer[axis] === "less" ? diff <= 0.25 : diff >= -0.25;
      if (axis === "unusual") return diff <= 0.6 && diff >= -1.3;
      return Math.abs(diff) <= 1.1;
    });

  const staysOnOkAxes = (c, axes) =>
    axes.every((axis) => Math.abs(c.position[axis] - source.position[axis]) <= (axis === "unusual" ? 0.6 : rules.near));

  const okUnusual = okAxes.filter((axis) => axis === "unusual");
  const buildPlan = (axes) => [
    [axes, okAxes, true],
    [axes, okUnusual, true],
    [axes, okAxes, false],
    [axes, okUnusual, false],
    [axes, [], false]
  ];

  const attempts = buildPlan(wantedAxes);
  let relaxedAxes = [...wantedAxes];
  for (const dropAxis of rules.drop) {
    if (relaxedAxes.length > 1 && relaxedAxes.includes(dropAxis)) {
      relaxedAxes = relaxedAxes.filter((axis) => axis !== dropAxis);
      attempts.push(...buildPlan(relaxedAxes));
    }
  }

  let matched = null;
  let keptAxes = wantedAxes;
  let lostFerment = false;
  for (const [moveAxes, stayAxes, requireBounds] of attempts) {
    for (const candidatePool of [fresh, untried]) {
      const candidates = sortByCost(
        candidatePool.filter(
          (c) =>
            c !== source &&
            stepsOk(c, moveAxes) &&
            keepsOtherAxes(c, moveAxes) &&
            staysOnOkAxes(c, stayAxes) &&
            (!requireBounds || withinBounds(c))
        )
      );
      if (candidates.length) {
        matched = candidates;
        keptAxes = moveAxes;
        lostFerment = okAxes.includes("unusual") && !stayAxes.includes("unusual");
        break;
      }
    }
    if (matched) break;
  }

  const movePhrase = and(keptAxes.map((axis) => words.moves[dirOf(axis)]));
  const axisWord = (c, axis) =>
    axis === "bright"
      ? word(data.quizWords.acidity, c.coded.acidity)
      : axis === "body"
        ? word(data.quizWords.body, c.coded.density)
        : word(data.quizWords.unusual, c.position.unusual) || words.noFerment;
  const moveReason = (c) =>
    `${fitCaption(c)} ${fill(words.compare, { name: source.name, words: keptAxes.map((axis) => axisWord(source, axis)).join(", ") })}`;

  if (matched) {
    if (!hadRobusta && matched.some((c) => !c.robusta)) matched = matched.filter((c) => !c.robusta);
    let first = matched[0];
    if (keptAxes.length === 1) {
      const dir = dirOf(keptAxes[0]);
      const preferred = [source.next[dir], ...(source.dirs[dir] || [])]
        .map((slug) => matched.find((c) => c.slug === slug))
        .find(Boolean);
      if (preferred && costOf(preferred) <= costOf(first) + rules.pagePrefer) first = preferred;
    }
    const moveDirs = keptAxes.map(dirOf);
    addPick(first, "move", cap(movePhrase), moveReason(first), { dirs: moveDirs });

    const second = matched.find((c) => !picks.some((p) => p.c === c) && isNotTwin(c));
    if (second) addPick(second, "move", `${words.labels.also} ${movePhrase}`, moveReason(second), { dirs: moveDirs });

    addPriorFavourite();
    fillFitSlots({ away, notAgainst: notAgainstBase, okNear, tiers: [0, 1] });

    const droppedNote =
      (keptAxes.length < wantedAxes.length
        ? " " + fill(words.dropped, { all: and(wantedAxes.map((axis) => words.moves[dirOf(axis)])), kept: movePhrase })
        : "") +
      (lostFerment && first.position.unusual < source.position.unusual - 0.6
        ? " " + fill(words.lostFerment, { move: movePhrase })
        : "");

    return {
      mode: "move",
      lead: `${fill(words.marked, { said: cap(said) })} ${fill(words.nextIs, { move: movePhrase })}${droppedNote}`,
      picks: formatPicks(),
      dirs: moveDirs
    };
  }

  // Case 3: visitor reached the edge of QQ's catalog on the requested axis
  const primaryAxis = wantedAxes[0];
  const primaryDir = dirOf(primaryAxis);
  const furtherCoffees = data.coffees.filter(
    (c) =>
      c !== source &&
      !c.out &&
      !c.decaf &&
      (lastAnswer[primaryAxis] === "more"
        ? c.position[primaryAxis] - source.position[primaryAxis] >= rules.step
        : c.position[primaryAxis] - source.position[primaryAxis] <= -rules.step)
  );
  const inMethodPool = furtherCoffees.filter((c) => poolSet.has(c));
  const named = sortByCost(inMethodPool).slice(0, 2);

  const notAgainstEdge = named.length ? (c) => !named.includes(c) && notAgainstBase(c) : notAgainstBase;
  let edgeTell;
  if (!furtherCoffees.length) {
    edgeTell = fill(words.edge, { dir: words.edgeDir[primaryDir], name: source.name, most: words.edgeMost[primaryDir] });
  } else if (inMethodPool.length) {
    const differentRows = AXES.filter(
      (axis) =>
        axis !== primaryAxis &&
        named.some((c) => Math.abs(c.position[axis] - source.position[axis]) > (axis === "unusual" ? 0.6 : 1.1))
    ).map((axis) => words.rowsBy[axis]);
    edgeTell = fill(words.edgeFar, {
      dir: words.edgeDir[primaryDir],
      name: source.name,
      list: and(named.map((c) => c.name)),
      rows: and(differentRows) || words.rowsBy.body
    });
  } else {
    edgeTell = fill(words.edgeMethod, {
      dir: words.edgeDir[primaryDir],
      name: source.name,
      method: words.methodIn[method] || ""
    });
  }

  addPriorFavourite();
  fillFitSlots({ away, notAgainst: notAgainstEdge, okNear });

  const edgeLead = picks.length
    ? edgeTell
    : `${edgeTell.replace(/ Вот что ближе всего:$/, "")} ${words.edgeNone}`;

  return {
    mode: "edge",
    edge: !furtherCoffees.length ? "most" : inMethodPool.length ? "far" : "method",
    lead: `${fill(words.marked, { said: cap(said) })} ${edgeLead}`,
    picks: formatPicks(),
    dirs: [primaryDir]
  };
}

/** Name the visitor's taste region once enough feedback answers have been collected. */
export function tasteName(state, data) {
  const words = data.words;
  const showRules = data.rules.show;
  const center = state.region.center;

  if (state.n < showRules.named) {
    const remaining = showRules.named - state.n;
    const extra = state.n
      ? fill(words.guessAnd, { n: `${state.n} ${plural(state.n, "ответу", "ответам", "ответам")}` })
      : "";
    return {
      named: false,
      text: fill(words.guess, {
        from: words.guessFrom[state.from === "quiz" ? "quiz" : "orders"] + extra,
        n: `${remaining} ${plural(remaining, "ответ", "ответа", "ответов")}`
      })
    };
  }

  const acid = center.bright < 2.5 ? "soft" : center.bright < 3.5 ? "mid" : "bright";
  const body = center.body >= 3.5 ? "dense" : center.body >= 2.5 ? "mid" : "light";
  const tasteAnswers = state.steps.filter((s) => s.w > 0).map((s) => s.a);
  const contradictory = AXES.some(
    (axis) => tasteAnswers.some((a) => a[axis] === "less") && tasteAnswers.some((a) => a[axis] === "more")
  );
  let meanSpread = AXES.reduce((sum, axis) => sum + state.region.spread[axis], 0) / AXES.length;
  if (!tasteAnswers.some((a) => AXES.some((axis) => a[axis] === "ok")) || contradictory) {
    meanSpread = Math.max(meanSpread, 1);
  }

  const bySlug = coffeeMapOf(data);
  const likedUnusual = state.steps
    .filter((s) => s.w > 0 && s.a.unusual === "ok")
    .map((s) => bySlug.get(s.a.slug)?.position.unusual ?? 0);
  const maxLikedUnusual = likedUnusual.length ? Math.max(...likedUnusual) : -1;
  const fermentWord =
    maxLikedUnusual >= 1.9
      ? words.okFerment[1]
      : maxLikedUnusual >= 0.9 && center.unusual < 0.9
        ? words.okFerment[0]
        : word(words.unusualWords, center.unusual);

  const regionKey = `${acid}-${body}`;
  return {
    named: true,
    region: regionKey,
    text: fill(words.named, {
      taste: data.quizWords.regions[regionKey][0] + fermentWord,
      sure: word(words.sureWords, meanSpread)
    })
  };
}

/** Determine whether an order is ready for post-delivery feedback on `today`. */
export function askState(order, today, data) {
  if (order.status !== "delivered" || !order.delivered || !today) return { ask: false, wait: null };
  const days = Math.floor((Date.parse(today.slice(0, 10)) - Date.parse(order.delivered.slice(0, 10))) / 864e5);
  const askRules = data.rules.ask;
  const from = Math.max(...order.items.map((item) => askRules.from[item.roast] ?? askRules.from["Эспрессо"]));
  return { ask: days >= from, wait: days < from ? from - days : 0, quiet: days > askRules.quiet, days, from };
}

/** Pick roast and grind settings for a coffee given method and visitor grind preference. */
export function setFor(coffee, method, need) {
  const fitInfo = method ? coffee.methods[method] : null;
  const roast = fitInfo?.ok ? fitInfo.roast : coffee.roasts.includes("Эспрессо") ? "Эспрессо" : coffee.roasts[0];
  let grind = fitInfo?.grind || "В зернах";
  if (need === "beans") grind = "В зернах";
  else if (need === "bags" || (need === "ground" && grind === "В зернах")) grind = "Фильтр";
  return { roast, grind, omni: !!fitInfo?.omni };
}

/** Infer default brewing method for an order line from its grind, roast, or prior answer. */
export function methodFor(item, lastMethod, data) {
  const fromGrind = data.rules.methodFromGrind[item.grind];
  if (fromGrind) return fromGrind;
  const methodRoast = (m) => data.methods[m]?.roast;
  if (lastMethod && (methodRoast(lastMethod) === "any" || methodRoast(lastMethod) === item.roast)) {
    return lastMethod;
  }
  return data.rules.methodFromRoast?.[item.roast] || lastMethod || null;
}

// ── Account view helpers (shared by src/templates/account*.mjs and scripts/feedbackpage.js) ──

/** Compute full account feedback state: replayed region, trail, next picks, and taste name. */
export function stateOf(account, answers, data, { quiz = null } = {}) {
  const roastByItem = new Map(
    account.orders.flatMap((order) => order.items.map((item) => [`${order.id}/${item.slug}`, item.roast]))
  );
  const deduped = [
    ...new Map(
      answers
        .filter((ans) => roastByItem.has(answerKey(ans)))
        .map((ans) => [`${answerKey(ans)}/${ans.issue ? "issue" : "taste"}`, { ...ans, roast: roastByItem.get(answerKey(ans)) }])
    ).values()
  ];

  const base = baseRegion({ quiz, first: account.first }, data);
  const st = replay(base, deduped, data);
  const newest = sortNewest(deduped);
  const lastTaste = newest.find((ans) => ans.method && !ans.issue);
  const need = newest.find((ans) => ans.need)?.need || null;
  const opts = { method: lastTaste?.method || null, milk: !!lastTaste?.milk, bought: account.bought };

  const byKey = new Map();
  for (const ans of deduped) {
    const key = answerKey(ans);
    if (!byKey.has(key) || (byKey.get(key).issue && !ans.issue)) byKey.set(key, ans);
  }

  return {
    base,
    st,
    answers: deduped,
    byKey,
    next: nextOf(st, data, opts),
    name: tasteName(st, data),
    opts,
    need,
    area: area(st.region, data),
    trail: [base.region, ...st.steps.filter((s) => s.w > 0).map((s) => s.after)].map((r) => area(r, data))
  };
}

/** Compute the reply block shown below a submitted coffee feedback form on an order page. */
export function replyOf(state, account, answer, data) {
  const words = data.words;
  const idx = state.st.steps.findIndex((s) => answerKey(s.a) === answerKey(answer) && !!s.a.issue === !!answer.issue);
  const step = state.st.steps[idx];
  if (!step) return null;

  if (answer.issue) {
    const issueCfg = data.rules.issues[answer.issue];
    return {
      said: issueCfg.label,
      issue: answer.issue,
      lines: [issueCfg.reply, answer.issue === "grind" && answer.need ? issueCfg.need[answer.need]?.[1] : ""].filter(Boolean),
      next: null
    };
  }

  const prefix = state.st.steps.slice(0, idx + 1);
  const partialNext = nextOf(
    { ...state.st, steps: prefix, region: step.after, n: prefix.filter((s) => s.w > 0).length },
    data,
    { method: answer.method || state.opts.method, milk: !!answer.milk, bought: account.bought }
  );
  const shift = shiftOf(step.before, step.after, data, answer);
  const lines = [];
  if (step.why === "roast") {
    lines.push(fill(words.half, { roast: words.roastFor[answer.roast] || "", method: words.methodIn[answer.method] || "" }));
  }
  lines.push(shift ? fill(words.moved, { where: shift }) : words.surer);

  const pick = partialNext.mode === "again" ? partialNext.picks.find((p) => p.role !== "again") : partialNext.picks[0];
  const issue = state.answers.find((x) => x.issue && answerKey(x) === answerKey(answer));
  if (issue) {
    const issueCfg = data.rules.issues[issue.issue];
    const detail = [issueCfg.reply, issue.issue === "grind" && issue.need ? issueCfg.need[issue.need]?.[1] : ""]
      .filter(Boolean)
      .join(" ");
    lines.push(`${issueCfg.label}: ${detail}`);
  }

  return {
    said: saidOf(answer, data),
    lines,
    next: pick
      ? {
          slug: pick.slug,
          name: pick.name,
          label: pick.label,
          line: fill(words.nextLine[partialNext.mode] || words.nextLine.none, {
            move: partialNext.mode === "move" ? pick.label.toLowerCase() : ""
          })
        }
      : null,
    mode: partialNext.mode
  };
}

/** Feedback status summary for a row on the orders list page. */
export function rowOf(state, order, today, data) {
  if (order.status !== "delivered") return { kind: "later", text: "" };
  const words = data.words;
  const ask = askState(order, today, data);
  const done = order.items.filter((item) => state.byKey.has(`${order.id}/${item.slug}`)).length;
  if (done === order.items.length) return { kind: "done", text: fill(words.rowDone, { n: done, all: order.items.length }) };
  if (!ask.ask) return { kind: "wait", text: fill(words.rowWait, { date: formatDayUTC(addDaysUTC(order.delivered, ask.from)) }) };
  return { kind: "ask", text: done ? fill(words.rowSome, { n: done, all: order.items.length }) : words.rowAsk };
}

/** Find the most recent delivered order with unanswered coffees for the profile prompt banner. */
export function promptOf(state, account, today, data) {
  const byDateDesc = [...account.orders].sort((a, b) => b.date.localeCompare(a.date));
  for (const order of byDateDesc) {
    const ask = askState(order, today, data);
    if (!ask.ask || ask.quiet) continue;
    const pending = order.items.filter((item) => !state.byKey.has(`${order.id}/${item.slug}`));
    if (pending.length) {
      return {
        order: order.id,
        key: `${order.id}:${pending.map((item) => item.slug).join(",")}`,
        title: fill(data.words.promptTitle, { names: and(pending.map((item) => item.name)) }),
        text: data.words.prompt
      };
    }
  }
  return null;
}

/** Purchase card status (answered vs pending feedback) for the purchases page. */
export function purchaseOf(state, account, slug, today, data) {
  const latest = sortNewest(state.answers.filter((ans) => ans.slug === slug))[0];
  if (latest) {
    return {
      kind: "done",
      order: latest.order,
      text: latest.issue ? data.rules.issues[latest.issue].label : fill(data.words.cardSaid, { said: cap(saidOf(latest, data)) })
    };
  }
  const order = [...account.orders]
    .sort((a, b) => b.date.localeCompare(a.date))
    .find((o) => o.items.some((item) => item.slug === slug));
  if (!order || order.status !== "delivered") return { kind: "later", order: order?.id, text: "" };
  return { kind: "ask", order: order.id, text: data.words.cardAsk };
}

/** Summary sentence of a visitor's past feedback on a coffee (kept for API compatibility). */
export function mineOf(answers, slug, data, orders = []) {
  const latest = sortNewest(answers.filter((ans) => ans.slug === slug))[0];
  if (!latest) return null;
  const iso = orders.find((o) => o.id === latest.order)?.date || latest.at;
  const monthIdx = iso ? new Date(iso.slice(0, 10) + "T00:00:00Z").getUTCMonth() : 0;
  const when = `в ${MONTHS_IN[monthIdx] || MONTHS_IN[0]}`;
  return latest.issue
    ? fill(data.words.mineIssue, { when, said: data.rules.issues[latest.issue].label.toLowerCase() })
    : fill(data.words.mine, { when, said: saidOf(latest, data) });
}

/** Default method and milk toggles for a feedback form based on order item and history. */
export function formStart(state, item, data) {
  const method = methodFor(item, state.opts.method, data);
  const prevForMethod = sortNewest(state.answers.filter((ans) => ans.method === method))[0];
  return { method, milk: !!prevForMethod?.milk };
}

/** Render escaped HTML for an order-page feedback reply. */
export function replyHtml(reply, slug, data, root) {
  const safeRoot = esc(root);
  const safeSlug = encodeURIComponent(slug);
  const linesHtml = reply.lines.map((line) => `<p class="fb__line">${esc(line)}</p>`).join("");
  const nextHtml = reply.next
    ? `<p class="fb__next">${esc(reply.next.line)} <a class="link" href="${safeRoot}coffee/${encodeURIComponent(reply.next.slug)}/">${esc(reply.next.name)}</a>. <a class="link" href="${safeRoot}account/#next">${esc(data.words.allNext)}</a></p>`
    : "";
  const shareHtml = reply.issue
    ? ""
    : `<a class="btn btn--text" href="${safeRoot}coffee/${safeSlug}/#people">${esc(data.words.share)}</a> `;
  return `<p class="fb__said">«${esc(cap(String(reply.said || "")))}»</p>${linesHtml}${nextHtml}<p class="fb__actions">${shareHtml}<button class="btn btn--text btn--line" type="button" data-fb-edit>${esc(reply.issue ? data.words.editTaste : data.words.edit)}</button></p>`;
}
