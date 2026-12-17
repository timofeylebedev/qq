// Catalog filters, sorting, URL state, live option counts, and "Для вас" saved taste integration.
import { riseGrid } from "./slider.js";
import { rank, nearOf, roastMiss, forYou } from "./choose.js";
import { loadTaste, loadFeedback } from "./tastesaved.js";
import { focusFrom } from "./ui.js";

const ROAST = { Эспрессо: "под эспрессо", Фильтр: "под фильтр" };
const GRIND = { "В зернах": "в зёрнах", Эспрессо: "помол для эспрессо", Фильтр: "помол для фильтра", Турка: "помол для турки" };
const MULTI = ["taste", "country", "process", "type", "line", "chip"];
const SOON = { kaskara: "появится каскара", dripy: "появятся дрипы", sety: "появятся сеты", merch: "появится мерч" };

export function initFilters() {
  const form = document.querySelector("[data-filters]"), grid = document.querySelector("[data-grid]");
  const D = JSON.parse(document.getElementById("choose-data").textContent);
  const heads = Object.fromEntries([...grid.querySelectorAll("[data-head]")].map((h) => [h.dataset.head, h]));
  const soon = document.querySelector("[data-soon]"), soonWhat = document.querySelector("[data-soon-what]");
  const reset = form.querySelector("[data-reset]"), status = form.querySelector("[data-status]");
  const AXES = D.axes.map((a) => a.id), DEFAULT = { sort: "popular", method: "", ...Object.fromEntries(AXES.map((k) => [k, ""])) };
  const coffees = [...grid.querySelectorAll("[data-card]")].map((el) => {
    const c = D.coffees.find((x) => x.slug === el.dataset.slug), link = el.querySelector(".card__link");
    return { ...c, el, price: +el.dataset.price, created: el.dataset.created, href: link.getAttribute("href"), link, tag: el.querySelector("[data-tag]"), set: Object.fromEntries([...el.querySelectorAll("[data-set]")].map((i) => [i.dataset.set, i])) };
  });
  const order = new Map(coffees.map((c, i) => [c, i])), dist = (a, b) => D.dist[a.i][b.i];
  const fb = loadFeedback(), youEl = form.querySelector("[data-you]"), youBox = youEl.querySelector("input");
  let you = null;
  const setYou = (taste) => {
    const moved = fb?.region?.center && fb.region.spread ? fb.region : null;
    you = taste ? forYou(D.coffees, moved || taste.region, { picks: taste.picks.map((p) => p.slug), method: taste.answers.method }) : null;
    youEl.hidden = !taste; youBox.disabled = !taste; if (!taste) youBox.checked = false;
  };
  setYou(loadTaste());

  const state = () => {
    const f = new FormData(form), s = { sort: f.get("sort") || "popular", method: f.get("method") || "", min: f.get("min") ? +f.get("min") : null, max: f.get("max") ? +f.get("max") : null };
    for (const k of AXES) s[k] = f.get(k) || "";
    for (const k of MULTI) s[k] = f.getAll(k);
    return s;
  };
  const read = () => {
    const q = new URLSearchParams(location.search);
    for (const el of form.elements) if (el.name) el.type === "checkbox" ? (el.checked = q.getAll(el.name).includes(el.value)) : el.type === "radio" ? (el.checked = (q.get(el.name) ?? DEFAULT[el.name] ?? "") === el.value) : el.type !== "submit" && el.type !== "reset" && (el.value = q.get(el.name) || "");
  };
  const own = new Set([...form.elements].map((el) => el.name).filter(Boolean));
  const write = (push) => {
    const q = new URLSearchParams(location.search); for (const k of own) q.delete(k);
    for (const [k, v] of new FormData(form)) if (v !== "" && DEFAULT[k] !== v) q.append(k, v);
    const s = q.toString(), url = location.pathname + (s ? "?" + s : "") + location.hash;
    if (url !== location.pathname + location.search + location.hash) history[push ? "pushState" : "replaceState"](null, "", url);
  };

  const none = () => "";
  const conditions = (s) => {
    const k = [];
    if (s.method) k.push({ id: "method", method: true, test: (c) => c.methods[s.method].ok, miss: roastMiss });
    for (const a of D.axes) if (s[a.id]) { const side = a[s[a.id] === "low" ? "low" : "high"]; k.push({ id: a.id, test: (c) => c.axes[a.id] === s[a.id], miss: none, near: (c) => nearOf(c, side) }); }
    if (s.taste.length) k.push({ id: "taste", test: (c) => s.taste.some((t) => c.tastes.includes(t)), miss: none });
    for (const id of s.chip) {
      if (id === "you") { if (you) k.push({ id: "chip-you", test: (c) => you.has(c.slug), miss: none }); continue; }
      const ch = D.chips.find((x) => x.id === id); if (ch) k.push({ id: "chip-" + id, test: (c) => c.chips.includes(id), miss: none, near: (c) => nearOf(c, ch) });
    }
    for (const key of ["type", "line"]) if (s[key].length) k.push({ id: key, test: (c) => s[key].includes(c[key]), miss: none });
    if (s.country.length) k.push({ id: "country", test: (c) => s.country.some((x) => c.countries.includes(x)), miss: none });
    if (s.process.length) k.push({ id: "process", test: (c) => s.process.some((x) => c.processes.includes(x)), miss: none });
    if (s.min != null || s.max != null) { const lo = s.min ?? 0, hi = s.max ?? Infinity; k.push({ id: "price", test: (c) => c.price >= lo && c.price <= hi, miss: none, near: (c) => (c.price < lo ? lo - c.price : c.price - hi) / 100 }); }
    return k;
  };
  const exactCount = (s) => { const k = conditions(s); return coffees.filter((c) => !c.out && k.every((x) => x.test(c))).length; };
  const SORT = {
    popular: (a, b) => order.get(a) - order.get(b), new: (a, b) => b.created.localeCompare(a.created) || order.get(a) - order.get(b),
    soft: (a, b) => a.coded.acidity - b.coded.acidity || b.coded.density - a.coded.density || order.get(a) - order.get(b),
    bright: (a, b) => b.coded.acidity - a.coded.acidity || a.coded.density - b.coded.density || order.get(a) - order.get(b),
    expensive: (a, b) => b.price - a.price || order.get(a) - order.get(b), cheap: (a, b) => a.price - b.price || order.get(a) - order.get(b)
  };

  function apply(push) {
    const s = state(), K = conditions(s), R = rank([...coffees].sort(SORT[s.sort] || SORT.popular), K, { dist });
    const any = K.length > 0, m = s.method && D.methods.find((x) => x.id === s.method), near = R.near.map((x) => x.c);
    const shown = !any ? [...R.exact, ...R.rest] : R.empty ? near : R.exact;
    for (const x of any && R.empty ? [heads.exact, heads.near, ...near] : shown) grid.append(x.el || x);
    for (const c of coffees) shown.includes(c) ? c.el.removeAttribute("data-out") : (grid.append(c.el), c.el.setAttribute("data-out", ""));
    heads.exact.hidden = !any || !R.empty; heads.exact.textContent = "Точно таких нет"; heads.near.hidden = !any || !R.empty || !near.length;
    let big = !any && s.sort === "popular" ? 4 : 0;
    for (const c of shown) {
      c.el.classList.toggle("card--half", big > 0); c.el.classList.toggle("card--third", big <= 0); big--;
      const fit = m && c.methods[m.id], fits = !!(fit && fit.ok), line = fits && R.exact.includes(c) ? `${fit.omni ? "Омни-обжарка" : `Обжарка ${ROAST[fit.roast]}`} · ${GRIND[fit.grind]}` : "";
      c.tag.textContent = line; c.tag.hidden = !line; c.set.roast.value = fits ? fit.roast : ""; c.set.grind.value = fits ? fit.grind : "";
      c.link.setAttribute("href", fits ? `${c.href}?${new URLSearchParams({ roast: fit.roast, grind: fit.grind })}` : c.href);
    }
    const countOf = (name, value) => exactCount(name === "chip" ? { ...s, chip: [...new Set([...s.chip, value])] } : name === "method" || AXES.includes(name) ? { ...s, [name]: value } : { ...s, [name]: [value] });
    for (const i of form.querySelectorAll("input[name]")) {
      const label = i.closest("label"), nEl = label?.querySelector("[data-n]");
      if (!nEl && !label?.classList.contains("check")) continue;
      const v = countOf(i.name, i.value); if (nEl) nEl.textContent = v; label.toggleAttribute("data-none", v === 0);
    }
    for (const d of form.querySelectorAll("[data-filter]")) {
      const v = d.querySelector("[data-filter-value]"), f = d.dataset.filter, picked = [...d.querySelectorAll("input:checked")].filter((i) => i.value).map((i) => i.closest("label").querySelector("span").textContent), nums = [...d.querySelectorAll('input[type="number"]')].map((i) => i.value);
      let text = v.dataset.all, on = false;
      if (f === "price") { if (nums[0] || nums[1]) { text = `${nums[0] || "…"} — ${nums[1] || "…"}`; on = true; } }
      else if (f === "sort" || f === "method") { text = picked[0] || text; on = f === "sort" ? s.sort !== "popular" : !!s.method; }
      else if (picked.length) { text = picked.map((t, j) => (j && f !== "country" && f !== "features" ? t.toLowerCase() : t[0].toUpperCase() + t.slice(1))).join(", "); on = true; }
      v.textContent = text; d.toggleAttribute("data-active", on);
    }
    reset.hidden = !any && s.sort === "popular";
    if (push === true) status.textContent = !any ? `Все ${R.exact.length} кофе` : R.empty ? `Точно таких нет. Похожих: ${near.length}` : `Подходят ${R.exact.length}`;
    write(push === true);
  }

  const tab = () => {
    const id = location.hash.slice(1) || "all", what = SOON[id];
    for (const t of document.querySelectorAll(".tab")) t.toggleAttribute("aria-current", false);
    document.querySelector(`.tab[data-tab="${what || id === "kofe" ? id : "all"}"]`)?.setAttribute("aria-current", "page");
    grid.hidden = form.hidden = !!what; soon.hidden = !what; if (what) soonWhat.textContent = what;
  };
  const rise = riseGrid(grid), changed = (push) => { apply(push); rise.deal(); };
  let typing = 0;
  form.addEventListener("change", (e) => { if (e.target.type !== "number") changed(true); });
  form.addEventListener("input", (e) => { if (e.target.type === "number") { apply(!typing); clearTimeout(typing); typing = setTimeout(() => (typing = 0), 800); } });
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("reset", () => setTimeout(() => { changed(true); focusFrom(form.querySelector(".filter summary")); }));
  addEventListener("hashchange", tab); addEventListener("popstate", () => { read(); apply(); });
  addEventListener("qq:taste", (e) => {
    const t = e.detail?.taste; if (!t) return; setYou(t);
    if (!e.detail.show) return apply();
    for (const el of form.elements) el.type === "checkbox" ? (el.checked = false) : el.type === "radio" ? (el.checked = (DEFAULT[el.name] ?? "") === el.value) : el.type === "number" && (el.value = "");
    youBox.checked = true;
    const m = t.answers.method && t.answers.method !== "none" && form.querySelector(`input[name="method"][value="${t.answers.method}"]`);
    if (m) m.checked = true; changed(true);
  });
  read(); apply(); tab();
}
