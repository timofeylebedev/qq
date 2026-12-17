// Account feedback UI: order forms, taste map hover/tap tips, next-coffee picks, and localStorage sync.
import F from "../data/feedback.json";
import { stateOf, replyOf, rowOf, promptOf, purchaseOf, mineOf, replyHtml, setFor } from "./feedback.js";
import { loadTaste, loadFeedback, FEEDBACK } from "./tastesaved.js";
import { save, load } from "./shop.js";
import { focusFrom } from "./ui.js";
import { esc } from "./util.js";

const CLOSED = "qq-fb-closed", AXES = ["bright", "body", "unusual"];
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = () => document.documentElement.dataset.root || "";

export function initFeedback() {
  const acc = JSON.parse($("[data-fb-account]").dataset.fbAccount);
  const today = acc.today || new Date().toISOString().slice(0, 10), quiz = loadTaste()?.region || null;
  let local = loadFeedback()?.answers || [], S;
  const coffee = new Map(F.coffees.map((c) => [c.slug, c])), kindOf = (a) => (a.issue || a.kind === "issue" ? "issue" : "taste");
  $("[data-fb-prompt-close]")?.addEventListener("click", (e) => { const pr = e.currentTarget.closest("[data-fb-prompt]"); save(CLOSED, pr.dataset.fbKey); pr.hidden = true; });

  const compute = () => {
    const m = new Map(acc.answers.map((a) => [`${a.order}/${a.slug}/${kindOf(a)}`, a]));
    for (const a of local) { const k = `${a.order}/${a.slug}/${kindOf(a)}`; a.cleared ? m.delete(k) : m.set(k, a); }
    S = stateOf(acc, [...m.values()], F, { quiz });
  };
  const keep = () => {
    const mine = Object.fromEntries([...new Set(S.answers.map((a) => a.slug))].map((s) => [s, mineOf(S.answers, s, F, acc.orders)]));
    save(FEEDBACK, { v: 1, at: new Date().toISOString(), answers: local, region: S.st.region, mine });
  };
  const drawForms = () => {
    for (const f of $$("[data-fb-form]")) {
      const a = S.byKey.get(`${f.dataset.order}/${f.dataset.slug}`), ask = $("[data-fb-ask]", f), rep = $("[data-fb-reply]", f);
      if (a && !f.hasAttribute("data-editing")) { const r = replyOf(S, acc, a, F); rep.innerHTML = r ? replyHtml(r, f.dataset.slug, F, root()) : ""; rep.hidden = false; ask.hidden = true; }
      else { rep.hidden = true; ask.hidden = false; }
    }
  };
  function draw() {
    compute(); drawForms();
    for (const el of $$("[data-fb-row]")) {
      const o = acc.orders.find((x) => x.id === el.dataset.fbRow), r = rowOf(S, o, today, F);
      el.className = `orow__fb orow__fb--${r.kind}`; el.innerHTML = r.kind === "ask" ? `<a class="orow__fblink" href="${root()}account/orders/${o.id}/#feedback">${esc(r.text)}</a>` : esc(r.text);
    }
    for (const el of $$("[data-fb-card]")) {
      const r = purchaseOf(S, acc, el.dataset.fbCard, today, F);
      el.className = `pcard__fb pcard__fb--${r.kind}`; el.innerHTML = r.kind === "later" ? esc(r.text) : `<a class="link" href="${root()}account/orders/${r.order}/#fb-${r.order}-${el.dataset.fbCard}">${esc(r.text)}</a>`;
    }
    const pr = $("[data-fb-prompt]");
    if (pr) {
      const p = promptOf(S, acc, today, F); pr.hidden = !p || load(CLOSED, "") === p.key;
      if (p) { pr.dataset.fbKey = p.key; $("[data-fb-prompt-title]", pr).textContent = p.title; $("[data-fb-prompt-link]", pr).setAttribute("href", `${root()}account/orders/${p.order}/#feedback`); }
    }
    const m = $("[data-fb-map]");
    if (m) {
      const r = S.area, now = S.trail.at(-1), e = $("[data-fb-area]", m);
      e.setAttribute("cx", (r.u * 110).toFixed(2)); e.setAttribute("cy", (r.v * 100).toFixed(2)); e.setAttribute("rx", Math.max(3, r.ru * 110).toFixed(2)); e.setAttribute("ry", Math.max(3, r.rv * 100).toFixed(2));
      $("[data-fb-trail]", m).setAttribute("points", S.trail.map((x) => `${(x.u * 110).toFixed(2)},${(x.v * 100).toFixed(2)}`).join(" "));
      $("[data-fb-now]", m).setAttribute("transform", `translate(${(now.u * 110).toFixed(2)} ${(now.v * 100).toFixed(2)})`);
    }
    const part = $("[data-fb-next]");
    if (part) {
      $("[data-fb-lead]", part).textContent = S.next.lead;
      const grid = $(".next__grid", part), items = new Map($$("[data-fb-item]", grid).map((el) => [el.dataset.fbItem, el]));
      for (const el of items.values()) el.hidden = true;
      for (const p of S.next.picks) {
        const el = items.get(p.slug); if (!el) continue;
        $("[data-fb-tag]", el).textContent = p.label; $(".card__text", el).textContent = p.text;
        const set = setFor(coffee.get(p.slug), S.opts.method, S.need), link = $(".card__link", el);
        link.dataset.href ||= link.getAttribute("href"); link.setAttribute("href", `${link.dataset.href}?${new URLSearchParams({ roast: set.roast, grind: set.grind })}`);
        for (const i of $$("[data-set]", el)) i.value = set[i.dataset.set] || "";
        el.hidden = false; grid.append(el);
      }
    }
  }

  const box = $("[data-fb-map] .mymap__box");
  if (box) {
    let shown = null, shownDot = null, timer = 0, touch = false;
    const hide = () => { clearTimeout(timer); if (shown) shown.hidden = true; shownDot?.classList.remove("is-on"); shown = shownDot = null; };
    const later = () => { clearTimeout(timer); timer = setTimeout(hide, 180); };
    const show = (dot) => {
      clearTimeout(timer); const tip = $(`[data-tip="${dot.dataset.dot}"]`, box);
      if (shown && shown !== tip) shown.hidden = true; shownDot?.classList.remove("is-on"); if (!tip) return;
      tip.hidden = false; shown = tip; shownDot = dot; dot.classList.add("is-on");
      const b = box.getBoundingClientRect(), d = $(".mymap__pt", dot).getBoundingClientRect();
      tip.style.left = `${Math.max(0, Math.min(b.width - tip.offsetWidth, d.left + d.width / 2 - b.left - tip.offsetWidth / 2))}px`;
      tip.style.top = `${d.top - b.top - tip.offsetHeight - 6}px`;
    };
    for (const dot of $$("[data-dot]", box)) {
      dot.addEventListener("pointerenter", (e) => { touch = e.pointerType === "touch"; if (!touch) show(dot); });
      dot.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") later(); });
      dot.addEventListener("focus", () => show(dot)); dot.addEventListener("blur", later);
      dot.addEventListener("click", (e) => { if (touch && shownDot !== dot) { e.preventDefault(); show(dot); } });
    }
    for (const tip of $$("[data-tip]", box)) { tip.addEventListener("pointerenter", () => clearTimeout(timer)); tip.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") later(); }); }
    document.addEventListener("pointerdown", (e) => { if (shown && !e.target.closest?.("[data-dot], [data-tip]")) hide(); });
  }

  const sync = (f) => {
    const issue = $('input[name="issue"]:checked', f);
    for (const i of $$('.fb__row input[type="radio"]', f)) i.required = !issue;
    $("[data-fb-need]", f).hidden = issue?.value !== "grind"; if (issue) $(".fb__other", f).open = true;
  };
  for (const f of $$("[data-fb-form]")) {
    let was = null;
    f.addEventListener("pointerdown", (e) => { const i = e.target.closest("label")?.querySelector('input[type="radio"]'); was = i?.checked ? i : null; });
    f.addEventListener("click", (e) => {
      const i = e.target.closest('input[type="radio"]'); if (i && i === was) { i.checked = false; was = null; sync(f); }
      if (!e.target.closest("[data-fb-edit]")) return;
      f.setAttribute("data-editing", ""); drawForms();
      const k = `${f.dataset.order}/${f.dataset.slug}`, t = S.answers.find((x) => !x.issue && `${x.order}/${x.slug}` === k), is = S.answers.find((x) => x.issue && `${x.order}/${x.slug}` === k), a = t || is;
      for (const r of AXES) for (const inp of $$(`input[name="${r}"]`, f)) inp.checked = t?.[r] === inp.value;
      for (const inp of $$('input[name="issue"]', f)) inp.checked = is?.issue === inp.value;
      for (const inp of $$('input[name="need"]', f)) inp.checked = is?.need === inp.value;
      if (a?.method) $('select[name="method"]', f).value = a.method; if (a) $('input[name="milk"]', f).checked = !!a.milk;
      sync(f); focusFrom($("select", f));
    });
    f.addEventListener("change", () => sync(f));
    f.addEventListener("submit", (e) => {
      e.preventDefault(); if (!f.reportValidity()) return;
      const d = new FormData(f), issue = d.get("issue") || null, at = new Date().toISOString().slice(0, 16);
      const base = { order: f.dataset.order, slug: f.dataset.slug, method: d.get("method") || null, milk: d.get("milk") === "yes" };
      const taste = { ...base, at: at + ":01" }; for (const k of AXES) if (d.get(k)) taste[k] = d.get(k);
      const hasTaste = !!(taste.bright && taste.body); if (!issue && !hasTaste) return;
      local = local.filter((x) => !(x.order === base.order && x.slug === base.slug));
      local.push(hasTaste ? taste : { ...base, at, kind: "taste", cleared: true }, issue ? { ...base, at, issue, ...(issue === "grind" && d.get("need") ? { need: d.get("need") } : {}) } : { ...base, at, kind: "issue", cleared: true });
      f.removeAttribute("data-editing");
      if (new URLSearchParams(location.search).has("fb")) history.replaceState(history.state, "", location.pathname + location.hash);
      draw(); keep(); focusFrom($("[data-fb-reply]", f));
    });
  }

  compute();
  const q = new URLSearchParams(location.search), slug = q.get("fb"), f = slug && $(`[data-fb-form][data-slug="${CSS.escape(slug)}"]`);
  if (f && !S.byKey.has(`${f.dataset.order}/${slug}`)) {
    f.setAttribute("data-editing", "");
    for (const k of AXES) { const v = q.get(k), i = v && $(`input[name="${k}"][value="${CSS.escape(v)}"]`, f); if (i) i.checked = true; }
  }
  draw(); if (local.length) keep();
}
