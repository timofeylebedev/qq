// Post-delivery feedback arithmetic & view helpers shared by build/feedback.mjs, templates, and browser.
import { update, fit, START, AXES } from "./taste.js";
import { clamp, cap, esc, and, fill, word, plural, MONTHS, area as mapArea, tasteWords as tw } from "./util.js";

const LIMITS = { bright: [0.9, 4.65], body: [2, 5], unusual: [-0.12, 3.52] };
const MONTHS_IN = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"];
const BY = new WeakMap(), byOf = (F) => BY.get(F) || BY.set(F, new Map(F.coffees.map((c) => [c.slug, c]))).get(F);
const keyOf = (a) => `${a.order}/${a.slug}`, newest = (ls) => [...ls].sort((x, y) => String(y.at).localeCompare(String(x.at)));
const dayOf = (iso) => { const d = new Date(iso.slice(0, 10) + "T00:00:00Z"); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
const addDays = (iso, n) => new Date(Date.parse(iso.slice(0, 10)) + n * 864e5).toISOString().slice(0, 10);

export const isTaste = (a) => !a.issue && AXES.some((k) => a[k]);
export const area = (r, F) => mapArea(r, F.axes);
export const tasteWords = (c, F) => tw(c, F.quizWords);

export function weightOf(a, F) {
  if (!isTaste(a)) return { w: 0, why: a.issue ? "issue" : "empty" };
  const c = byOf(F).get(a.slug), m = F.methods[a.method];
  return c && m && m.roast !== "any" && a.roast && a.roast !== m.roast && !c.omni ? { w: F.rules.weights.wrongRoast, why: "roast" } : { w: 1, why: "" };
}

export function baseRegion({ quiz = null, first = [] } = {}, F) {
  if (quiz?.center) return { region: { center: { ...quiz.center }, spread: { ...quiz.spread }, ...(quiz.flavour ? { flavour: quiz.flavour } : {}) }, from: "quiz" };
  const cs = first.map((s) => byOf(F).get(s)).filter(Boolean);
  if (!cs.length) return { region: { center: { ...START.center }, spread: { ...START.spread } }, from: "none" };
  const center = Object.fromEntries(AXES.map((k) => [k, +(cs.reduce((s, c) => s + c.position[k], 0) / cs.length).toFixed(3)]));
  return { region: { center, spread: { ...START.spread } }, from: "orders" };
}

export function replay(base, answers, F) {
  const last = new Map();
  for (const a of answers) last.set(`${keyOf(a)}/${a.issue ? "issue" : "taste"}`, a);
  let region = base.region; const steps = [];
  for (const a of [...last.values()].sort((x, y) => String(x.at).localeCompare(String(y.at)))) {
    const { w, why } = weightOf(a, F), c = byOf(F).get(a.slug), before = region;
    if (w > 0 && c) {
      const full = update(region, c.position, a), center = { ...region.center }, spread = { ...region.spread };
      for (const k of AXES) {
        const [lo, hi] = (F.limits || LIMITS)[k], was = region.center[k];
        center[k] = +clamp(was + w * (full.center[k] - was), Math.min(lo, was), Math.max(hi, was)).toFixed(3);
        spread[k] = +(region.spread[k] * (full.spread[k] / region.spread[k]) ** w).toFixed(3);
      }
      region = { ...region, center, spread };
    }
    steps.push({ a, w, why, before, after: region });
  }
  return { region, steps, n: steps.filter((s) => s.w > 0).length, from: base.from };
}

export const shiftOf = (before, after, F, a = null) =>
  and(AXES.filter((k) => !a || a[k] === "less" || a[k] === "more").map((k) => [k, after.center[k] - before.center[k]]).filter(([, d]) => Math.abs(d) >= 0.12).map(([k, d]) => F.words.shift[k][d > 0 ? 1 : 0]));

export const saidOf = (a, F) => {
  const bits = AXES.filter((k) => a[k] && a[k] !== "ok").map((k) => F.rules.axes[k][a[k]].toLowerCase());
  return bits.length ? bits.join(", ") : F.rules.axes.bright.ok.toLowerCase();
};

export function nextOf(st, F, { method = null, milk = false, bought = [] } = {}) {
  const N = F.rules.next, W = F.words, by = byOf(F), region = st.region;
  const tasted = new Set(st.steps.filter((s) => s.w > 0).map((s) => s.a.slug)), had = new Set(bought);
  const pool = F.coffees.filter((c) => !c.out && !c.decaf && (!method || c.methods[method]?.ok));
  const cost = (c) => fit(region, { ...c.position, flavour: c.flavour }, F.S) + (milk && !c.milk ? N.milkCost : 0);
  const sorted = (ls) => [...ls].sort((x, y) => cost(x) - cost(y) || x.i - y.i), dist = (x, y) => F.dist[x.i][y.i];
  const fresh = pool.filter((c) => !tasted.has(c.slug) && !had.has(c.slug)), untried = pool.filter((c) => !tasted.has(c.slug));
  const picks = [], add = (c, role, label, text, extra = {}) => c && !picks.some((p) => p.c === c) && picks.push({ c, role, label, text, ...extra });
  const notTwin = (c) => picks.every((p) => dist(p.c, c) >= N.twin);
  const fitText = (c) => tasteWords(c, F) + (region.center.unusual >= 1.4 && c.position.unusual < 0.9 ? ` ${W.butClassic}` : "");
  const out = (ls) => ls.map((p) => ({ slug: p.c.slug, name: p.c.name, role: p.role, label: p.label, text: p.text, ...(p.dirs ? { dirs: p.dirs } : {}) }));

  const lo = {}, hi = {}, lastBy = new Map();
  for (const s of st.steps) if (s.w > 0) lastBy.set(s.a.slug, s.a);
  for (const [slug, x] of lastBy) { const c = by.get(slug); if (c) for (const k of AXES) { if (x[k] === "more") lo[k] = Math.max(lo[k] ?? -9, c.position[k]); if (x[k] === "less") hi[k] = Math.min(hi[k] ?? 9, c.position[k]); } }
  const between = (c) => AXES.every((k) => (lo[k] == null || c.position[k] > lo[k] + 0.2) && (hi[k] == null || c.position[k] < hi[k] - 0.2));
  const favs = sorted([...lastBy].filter(([, x]) => isTaste(x) && AXES.every((k) => !x[k] || x[k] === "ok")).map(([s]) => by.get(s)).filter((c) => c && pool.includes(c)));
  const R = region.center, SP = region.spread, hadRobusta = st.steps.some((x) => x.w > 0 && by.get(x.a.slug)?.robusta);
  const inside = (c) => Math.abs(c.position.bright - R.bright) <= clamp(SP.bright, 0.8, 1) && Math.abs(c.position.body - R.body) <= clamp(SP.body, 0.8, 1) && c.position.unusual - R.unusual <= 0.8 && R.unusual - c.position.unusual <= 2 && (!c.robusta || hadRobusta);

  let away = () => true, notAgainst = () => true, okNear = () => true, tiers = [0, 1, 2, 3];
  const TIERS = [[(c) => away(c), true], [(c) => away(c), false], [(c) => notAgainst(c), true], [(c) => notAgainst(c), false]];
  const best = (ls, t) => sorted(ls).find((c) => !picks.some((p) => p.c === c) && notTwin(c) && TIERS[t][0](c) && okNear(c) && (!TIERS[t][1] || inside(c)) && (!c.robusta || hadRobusta));
  const finishFit = () => { for (const t of tiers) for (const ls of [fresh, untried]) while (picks.length < 3) { const c = best(ls, t); if (!c) break; add(c, "fit", W.labels.fit, fitText(c)); } };

  const lastStep = [...st.steps].reverse().find((s) => s.w > 0);
  if (!lastStep) { finishFit(); return { mode: "none", lead: W.noTaste, picks: out(picks) }; }
  const a = lastStep.a, L = by.get(a.slug), said = saidOf(a, F), want = AXES.filter((k) => a[k] === "less" || a[k] === "more"), oks = AXES.filter((k) => a[k] === "ok");
  const again = () => { const f = favs.find((c) => c !== L && !picks.some((p) => p.c === c)); if (f && picks.length < 3) add(f, "again", W.labels.again, `${W.okSaid} ${tasteWords(f, F)}`); };
  okNear = (c) => AXES.every((k) => a[k] === "less" || a[k] === "more" || (k !== "unusual" ? Math.abs(c.position[k] - L.position[k]) <= 1.1 : c.position[k] - L.position[k] <= 0.6 && c.position[k] - L.position[k] >= (a.unusual === "ok" ? -0.9 : -1.3)));

  if (!want.length) {
    if (pool.includes(L)) add(L, "again", W.labels.again, fill(W.marked, { said: cap(said) }));
    const close = (c) => Math.abs(c.position.bright - L.position.bright) <= 0.6 && Math.abs(c.position.body - L.position.body) <= 0.6 && (L.position.unusual < 0.9 ? c.position.unusual < 0.9 : c.position.unusual >= 0.9 && Math.abs(c.position.unusual - L.position.unusual) <= 0.6);
    let sim = null;
    for (const ls of [fresh, untried]) sim ||= [...ls].filter((c) => c !== L && close(c) && picks.every((p) => p.c === L || dist(p.c, c) >= N.twin)).sort((x, y) => dist(L, x) - dist(L, y))[0] || null;
    if (sim) add(sim, "similar", W.labels.similar, likeText(sim, L, F)); else again();
    finishFit();
    if (!picks.length) for (const ls of [fresh, untried]) for (const c of sorted(ls)) if (picks.length < 3 && c !== L && !picks.some((p) => p.c === c) && notTwin(c) && (!c.robusta || hadRobusta)) add(c, "method", W.labels.method, fitText(c));
    return { mode: "again", lead: `${fill(W.marked, { said: cap(said) })} ${!pool.includes(L) ? W.againNot : sim ? W.again : W.againOnly}`, picks: out(picks) };
  }

  const dirOf = (k) => F.rules.axes[k].move[a[k]];
  away = (c) => want.every((k) => (a[k] === "less" ? c.position[k] < L.position[k] - 0.2 : c.position[k] > L.position[k] + 0.2));
  notAgainst = (c) => want.every((k) => (a[k] === "less" ? c.position[k] <= L.position[k] + 0.25 : c.position[k] >= L.position[k] - 0.25));
  const stepsOk = (c, ks) => ks.every((k) => {
    const d = c.position[k] - L.position[k], dir = dirOf(k);
    if (dir === "softer") return d <= -N.step && c.position.body - L.position.body <= 1 && c.position.unusual - L.position.unusual <= 0.5;
    if (dir === "classic") return d <= -N.step && c.coded.ferment === 0 && c.position.unusual < 0.3;
    if (dir === "unusual") return d >= N.step && c.position.unusual >= 0.9;
    return a[k] === "more" ? d >= N.step : d <= -N.step;
  });
  const keeps = (c, ws) => AXES.every((k) => ws.includes(k) || (want.includes(k) ? (a[k] === "less" ? c.position[k] - L.position[k] <= 0.25 : c.position[k] - L.position[k] >= -0.25) : k === "unusual" ? c.position[k] - L.position[k] <= 0.6 && c.position[k] - L.position[k] >= -1.3 : Math.abs(c.position[k] - L.position[k]) <= 1.1));
  const stays = (c, ks) => ks.every((k) => Math.abs(c.position[k] - L.position[k]) <= (k === "unusual" ? 0.6 : N.near));
  const oksU = oks.filter((k) => k === "unusual"), plan = (ws) => [[ws, oks, true], [ws, oksU, true], [ws, oks, false], [ws, oksU, false], [ws, [], false]];
  const tries = plan(want); let ks = [...want];
  for (const k of N.drop) if (ks.length > 1 && ks.includes(k)) { ks = ks.filter((x) => x !== k); tries.push(...plan(ks)); }
  let got = null, kept = want, lostFerment = false;
  for (const [ws, os, inB] of tries) {
    for (const ls of [fresh, untried]) { const can = sorted(ls.filter((c) => c !== L && stepsOk(c, ws) && keeps(c, ws) && stays(c, os) && (!inB || between(c)))); if (can.length) { got = can; kept = ws; lostFerment = oks.includes("unusual") && !os.includes("unusual"); break; } }
    if (got) break;
  }
  const moveWord = and(kept.map((k) => W.moves[dirOf(k)]));
  const axisWord = (c, k) => k === "bright" ? word(F.quizWords.acidity, c.coded.acidity) : k === "body" ? word(F.quizWords.body, c.coded.density) : word(F.quizWords.unusual, c.position.unusual) || W.noFerment;
  const why = (c) => `${fitText(c)} ${fill(W.compare, { name: L.name, words: kept.map((k) => axisWord(L, k)).join(", ") })}`;
  if (got) {
    if (!hadRobusta && got.some((c) => !c.robusta)) got = got.filter((c) => !c.robusta);
    let first = got[0];
    if (kept.length === 1) { const d = dirOf(kept[0]), page = [L.next[d], ...(L.dirs[d] || [])].map((s) => got.find((c) => c.slug === s)).find(Boolean); if (page && cost(page) <= cost(first) + N.pagePrefer) first = page; }
    add(first, "move", cap(moveWord), why(first), { dirs: kept.map(dirOf) });
    const second = got.find((c) => !picks.some((p) => p.c === c) && notTwin(c));
    if (second) add(second, "move", `${W.labels.also} ${moveWord}`, why(second), { dirs: kept.map(dirOf) });
    tiers = [0, 1]; again(); finishFit();
    const dropped = (kept.length < want.length ? " " + fill(W.dropped, { all: and(want.map((k) => W.moves[dirOf(k)])), kept: moveWord }) : "") + (lostFerment && first.position.unusual < L.position.unusual - 0.6 ? " " + fill(W.lostFerment, { move: moveWord }) : "");
    return { mode: "move", lead: `${fill(W.marked, { said: cap(said) })} ${fill(W.nextIs, { move: moveWord })}${dropped}`, picks: out(picks), dirs: kept.map(dirOf) };
  }

  const k0 = want[0], d = dirOf(k0);
  const others = F.coffees.filter((c) => c !== L && !c.out && !c.decaf && (a[k0] === "more" ? c.position[k0] - L.position[k0] >= N.step : c.position[k0] - L.position[k0] <= -N.step));
  const here = others.filter((c) => pool.includes(c)), named = sorted(here).slice(0, 2);
  if (named.length) { const was = notAgainst; notAgainst = (c) => !named.includes(c) && was(c); }
  const tell = !others.length ? fill(W.edge, { dir: W.edgeDir[d], name: L.name, most: W.edgeMost[d] })
    : here.length ? fill(W.edgeFar, { dir: W.edgeDir[d], name: L.name, list: and(named.map((c) => c.name)), rows: and(AXES.filter((k) => k !== k0 && named.some((c) => Math.abs(c.position[k] - L.position[k]) > (k === "unusual" ? 0.6 : 1.1))).map((k) => W.rowsBy[k])) || W.rowsBy.body })
    : fill(W.edgeMethod, { dir: W.edgeDir[d], name: L.name, method: W.methodIn[method] || "" });
  again(); finishFit();
  return { mode: "edge", edge: !others.length ? "most" : here.length ? "far" : "method", lead: `${fill(W.marked, { said: cap(said) })} ${picks.length ? tell : tell.replace(/ Вот что ближе всего:$/, "") + " " + W.edgeNone}`, picks: out(picks), dirs: [d] };
}

function likeText(c, L, F) {
  const W = F.words.like, same = [], diff = [];
  for (const k of AXES) {
    const d = c.position[k] - L.position[k];
    if (k === "unusual" && L.position.unusual < 0.9 && c.position.unusual < 0.9) continue;
    (Math.abs(d) < 0.3 ? same : diff).push(Math.abs(d) < 0.3 ? W.same[k] : W.diff[k][d > 0 ? 1 : 0]);
  }
  const head = [same.length ? `${and(same)} ${W.theSame[same.length > 1 ? 1 : 0]}` : "", and(diff)].filter(Boolean).join(", ");
  return `${cap(head)}.${c.descriptors.length ? ` Во вкусе ${c.descriptors.map((x) => x.toLowerCase()).join(", ")}.` : ""}${c.robusta ? ` ${F.quizWords.robusta}` : ""}`;
}

export function tasteName(st, F) {
  const W = F.words, S = F.rules.show, c = st.region.center;
  if (st.n < S.named) {
    const left = S.named - st.n, n = st.n ? fill(W.guessAnd, { n: `${st.n} ${plural(st.n, "ответу", "ответам", "ответам")}` }) : "";
    return { named: false, text: fill(W.guess, { from: W.guessFrom[st.from === "quiz" ? "quiz" : "orders"] + n, n: `${left} ${plural(left, "ответ", "ответа", "ответов")}` }) };
  }
  const acid = c.bright < 2.5 ? "soft" : c.bright < 3.5 ? "mid" : "bright", body = c.body >= 3.5 ? "dense" : c.body >= 2.5 ? "mid" : "light";
  const taps = st.steps.filter((x) => x.w > 0).map((x) => x.a), torn = AXES.some((k) => taps.some((x) => x[k] === "less") && taps.some((x) => x[k] === "more"));
  let mean = AXES.reduce((s, k) => s + st.region.spread[k], 0) / AXES.length;
  if (!taps.some((x) => AXES.some((k) => x[k] === "ok")) || torn) mean = Math.max(mean, 1);
  const liked = st.steps.filter((x) => x.w > 0 && x.a.unusual === "ok").map((x) => byOf(F).get(x.a.slug)?.position.unusual ?? 0);
  const top = liked.length ? Math.max(...liked) : -1;
  const ferment = top >= 1.9 ? W.okFerment[1] : top >= 0.9 && c.unusual < 0.9 ? W.okFerment[0] : word(W.unusualWords, c.unusual);
  return { named: true, region: `${acid}-${body}`, text: fill(W.named, { taste: F.quizWords.regions[`${acid}-${body}`][0] + ferment, sure: word(W.sureWords, mean) }) };
}

export function askState(order, today, F) {
  if (order.status !== "delivered") return { ask: false, wait: null };
  const d = Math.floor((Date.parse(today.slice(0, 10)) - Date.parse(order.delivered.slice(0, 10))) / 864e5), A = F.rules.ask;
  const from = Math.max(...order.items.map((it) => A.from[it.roast] ?? A.from["Эспрессо"]));
  return { ask: d >= from, wait: d < from ? from - d : 0, quiet: d > A.quiet, days: d, from };
}

export function setFor(c, method, need) {
  const f = method ? c.methods[method] : null, roast = f?.ok ? f.roast : c.roasts.includes("Эспрессо") ? "Эспрессо" : c.roasts[0];
  let grind = f?.grind || "В зернах";
  if (need === "beans") grind = "В зернах"; else if (need === "bags" || (need === "ground" && grind === "В зернах")) grind = "Фильтр";
  return { roast, grind, omni: !!f?.omni };
}

export function methodFor(item, last, F) {
  const g = F.rules.methodFromGrind[item.grind], want = (m) => F.methods[m]?.roast;
  return g || (last && (want(last) === "any" || want(last) === item.roast) ? last : F.rules.methodFromRoast?.[item.roast] || last || null);
}

// ── Account view helpers (shared by src/templates/account*.mjs and scripts/feedbackpage.js) ──
export function stateOf(acc, answers, F, { quiz = null } = {}) {
  const roastOf = new Map(acc.orders.flatMap((o) => o.items.map((it) => [`${o.id}/${it.slug}`, it.roast])));
  const list = [...new Map(answers.filter((a) => roastOf.has(keyOf(a))).map((a) => [`${keyOf(a)}/${a.issue ? "issue" : "taste"}`, { ...a, roast: roastOf.get(keyOf(a)) }])).values()];
  const base = baseRegion({ quiz, first: acc.first }, F), st = replay(base, list, F), sorted = newest(list);
  const last = sorted.find((a) => a.method && !a.issue), need = sorted.find((a) => a.need)?.need || null;
  const opts = { method: last?.method || null, milk: !!last?.milk, bought: acc.bought }, byKey = new Map();
  for (const a of list) if (!byKey.has(keyOf(a)) || (byKey.get(keyOf(a)).issue && !a.issue)) byKey.set(keyOf(a), a);
  return { base, st, answers: list, byKey, next: nextOf(st, F, opts), name: tasteName(st, F), opts, need, area: area(st.region, F), trail: [base.region, ...st.steps.filter((x) => x.w > 0).map((x) => x.after)].map((r) => area(r, F)) };
}

export function replyOf(S, acc, a, F) {
  const W = F.words, i = S.st.steps.findIndex((x) => keyOf(x.a) === keyOf(a) && !!x.a.issue === !!a.issue), step = S.st.steps[i];
  if (!step) return null;
  if (a.issue) { const I = F.rules.issues[a.issue]; return { said: I.label, issue: a.issue, lines: [I.reply, a.issue === "grind" && a.need ? I.need[a.need]?.[1] : ""].filter(Boolean), next: null }; }
  const slice = S.st.steps.slice(0, i + 1), n = nextOf({ ...S.st, steps: slice, region: step.after, n: slice.filter((x) => x.w > 0).length }, F, { method: a.method || S.opts.method, milk: !!a.milk, bought: acc.bought });
  const shift = shiftOf(step.before, step.after, F, a), lines = [];
  if (step.why === "roast") lines.push(fill(W.half, { roast: W.roastFor[a.roast] || "", method: W.methodIn[a.method] || "" }));
  lines.push(shift ? fill(W.moved, { where: shift }) : W.surer);
  const pick = n.mode === "again" ? n.picks.find((p) => p.role !== "again") : n.picks[0], issue = S.answers.find((x) => x.issue && keyOf(x) === keyOf(a));
  if (issue) { const I = F.rules.issues[issue.issue]; lines.push(`${I.label}: ${[I.reply, issue.issue === "grind" && issue.need ? I.need[issue.need]?.[1] : ""].filter(Boolean).join(" ")}`); }
  return { said: saidOf(a, F), lines, next: pick ? { slug: pick.slug, name: pick.name, label: pick.label, line: fill(W.nextLine[n.mode] || W.nextLine.none, { move: n.mode === "move" ? pick.label.toLowerCase() : "" }) } : null, mode: n.mode };
}

export function rowOf(S, o, today, F) {
  if (o.status !== "delivered") return { kind: "later", text: "" };
  const W = F.words, A = askState(o, today, F), done = o.items.filter((it) => S.byKey.has(`${o.id}/${it.slug}`)).length;
  return done === o.items.length ? { kind: "done", text: fill(W.rowDone, { n: done, all: o.items.length }) } : !A.ask ? { kind: "wait", text: fill(W.rowWait, { date: dayOf(addDays(o.delivered, A.from)) }) } : { kind: "ask", text: done ? fill(W.rowSome, { n: done, all: o.items.length }) : W.rowAsk };
}

export function promptOf(S, acc, today, F) {
  for (const o of [...acc.orders].sort((x, y) => y.date.localeCompare(x.date))) {
    const A = askState(o, today, F); if (!A.ask || A.quiet) continue;
    const left = o.items.filter((it) => !S.byKey.has(`${o.id}/${it.slug}`));
    if (left.length) return { order: o.id, key: `${o.id}:${left.map((it) => it.slug).join(",")}`, title: fill(F.words.promptTitle, { names: and(left.map((it) => it.name)) }), text: F.words.prompt };
  }
  return null;
}

export function purchaseOf(S, acc, slug, today, F) {
  const mine = newest(S.answers.filter((a) => a.slug === slug))[0];
  if (mine) return { kind: "done", order: mine.order, text: mine.issue ? F.rules.issues[mine.issue].label : fill(F.words.cardSaid, { said: cap(saidOf(mine, F)) }) };
  const o = [...acc.orders].sort((x, y) => y.date.localeCompare(x.date)).find((x) => x.items.some((it) => it.slug === slug));
  return !o || o.status !== "delivered" ? { kind: "later", order: o?.id, text: "" } : { kind: "ask", order: o.id, text: F.words.cardAsk };
}

export function mineOf(answers, slug, F, orders = []) {
  const a = newest(answers.filter((a) => a.slug === slug))[0]; if (!a) return null;
  const when = `в ${MONTHS_IN[new Date((orders.find((x) => x.id === a.order)?.date || a.at).slice(0, 10) + "T00:00:00Z").getUTCMonth()]}`;
  return a.issue ? fill(F.words.mineIssue, { when, said: F.rules.issues[a.issue].label.toLowerCase() }) : fill(F.words.mine, { when, said: saidOf(a, F) });
}

export const formStart = (S, it, F) => { const method = methodFor(it, S.opts.method, F); return { method, milk: !!newest(S.answers.filter((a) => a.method === method))[0]?.milk }; };

export const replyHtml = (r, slug, F, root) =>
  `<p class="fb__said">«${esc(cap(String(r.said || "")))}»</p>${r.lines.map((l) => `<p class="fb__line">${esc(l)}</p>`).join("")}${r.next ? `<p class="fb__next">${esc(r.next.line)} <a class="link" href="${root}coffee/${r.next.slug}/">${esc(r.next.name)}</a>. <a class="link" href="${root}account/#next">${esc(F.words.allNext)}</a></p>` : ""}<p class="fb__actions">${r.issue ? "" : `<a class="btn btn--text" href="${root}coffee/${slug}/#people">${esc(F.words.share)}</a> `}<button class="btn btn--text btn--line" type="button" data-fb-edit>${esc(r.issue ? F.words.editTaste : F.words.edit)}</button></p>`;
