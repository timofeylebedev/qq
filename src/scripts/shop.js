// Local shop state: add-to-bag, favourites, bag page, favourites page, and 3-step checkout.
import { plural } from "./util.js";

export const KEY = "qq-bag", FAV = "qq-fav";
export const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v != null && Array.isArray(v) === Array.isArray(d) && typeof v === typeof d ? v : d; } catch { return d; } };
export const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const rub = (n) => (n || n === 0 ? Number(n).toLocaleString("ru-RU").replace(/\s/g, "\u00a0") + "\u00a0₽" : "—");
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function badge() {
  const n = load(KEY, []).reduce((s, x) => s + (x.qty || 1), 0), fav = load(FAV, []);
  for (const el of $$("[data-bag-count]")) { el.textContent = n; el.hidden = !n; }
  for (const b of $$("[data-fav]")) b.setAttribute("aria-pressed", String(fav.includes(b.dataset.fav)));
}
let toastTimer;
export function toast(text) {
  const t = $("[data-toast]"); if (!t) return;
  t.textContent = text; t.dataset.on = ""; clearTimeout(toastTimer); toastTimer = setTimeout(() => delete t.dataset.on, 2400);
}
const priceOf = (f) => {
  const r = $('.buy__weights input:checked, input[name="weight"]:checked', f), each = Number(r?.dataset.price || 0), qty = Number($("[data-qty]", f)?.textContent || 1);
  return { each, qty, total: each * qty, weight: r?.value };
};
const updateBuy = (f) => {
  const p = priceOf(f), add = $(".buy__add", f), minus = $('[data-step="-1"]', f);
  for (const out of $$("[data-price-out]", f)) out.textContent = rub(p.total);
  if (add?.hasAttribute("aria-label")) add.setAttribute("aria-label", add.getAttribute("aria-label").replace(/: (.+?), [^,]+, [^,]+$/, `: $1, ${p.weight}, ${rub(p.total)}`));
  if (minus) minus.setAttribute("aria-disabled", String(p.qty <= 1));
};

export function initShop() {
  badge();
  const q = new URLSearchParams(location.search), bar = $("[data-buybar]");
  if (bar) for (const k of ["grind", "roast"]) { const r = q.get(k) && $$(`input[name="${k}"]`, bar).find((x) => x.value === q.get(k)); if (r) r.checked = true; }
  for (const form of $$("[data-buy]")) {
    updateBuy(form);
    const pick = $("[data-weight-select]", form), cell = $(".buy__weights", form);
    pick?.addEventListener("change", (e) => { e.stopPropagation(); const r = $$('input[type="radio"]', form).find((x) => x.value === pick.value); if (r && !r.checked) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); } });
    form.addEventListener("change", () => { const r = $('input[type="radio"]:checked', form); if (pick && r) pick.value = r.value; updateBuy(form); });
    cell?.addEventListener("click", (e) => {
      if (e.target.closest("label, input, select")) return;
      const rs = $$('input[type="radio"]', cell), i = rs.findIndex((r) => r.checked), next = rs[(i + 1) % rs.length];
      if (next && next !== rs[i]) { next.checked = true; next.dispatchEvent(new Event("change", { bubbles: true })); }
    });
    form.addEventListener("click", (e) => {
      const step = e.target.closest("[data-step]"); if (!step || step.getAttribute("aria-disabled") === "true") return;
      const el = $("[data-qty]", form); el.textContent = Math.min(99, Math.max(1, Number(el.textContent) + Number(step.dataset.step))); updateBuy(form);
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const p = priceOf(form), d = new FormData(form), bag = load(KEY, []);
      bag.push({ slug: form.dataset.slug, weight: p.weight, grind: d.get("grind"), roast: d.get("roast"), qty: p.qty, price: p.each });
      save(KEY, bag); badge();
      toast(`${($(".card__link", form.closest("[data-card]") || document) || $("h1"))?.textContent.trim() || ""} — в корзине`);
      const add = $(".buy__add", form); if (add) { delete add.dataset.added; void add.offsetWidth; add.dataset.added = ""; }
    });
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fav]"); if (!b) return;
    const fav = new Set(load(FAV, [])); fav.has(b.dataset.fav) ? fav.delete(b.dataset.fav) : fav.add(b.dataset.fav); save(FAV, [...fav]); badge();
  });
  for (const f of $$("[data-newsletter]")) f.addEventListener("submit", (e) => { e.preventDefault(); toast("Спасибо! Подписка заработает вместе с магазином"); f.reset(); });
  addEventListener("storage", badge);
  initCart(); initFavs(); initCheckout();
}

function initCart() {
  const list = $("[data-cart-list]"); if (!list) return;
  const catalog = new Map(JSON.parse($("[data-catalog]").textContent).map((p) => [p.slug, p]));
  const tpl = $("[data-cart-item]"), goneTpl = $("[data-cart-gone]"), later = $("[data-cart-later-list]"), gone = $("[data-cart-gone-list]");
  const panel = $("[data-cart-summary]"), all = $("[data-cart-all]"), lines = [], nodes = new Map();
  const sameLine = (a, b) => ["slug", "weight", "grind", "roast", "later"].every((k) => a[k] === b[k]);
  for (const x of load(KEY, [])) {
    const p = catalog.get(x.slug); if (!p) continue;
    const l = { slug: x.slug, qty: Math.max(1, Number(x.qty) || 1), later: !!x.later, weight: p.weights.some(([w]) => w === x.weight) ? x.weight : p.weights[0][0], grind: p.grind.includes(x.grind) ? x.grind : p.grind[0], roast: p.roasts.some(([u]) => u === x.roast) ? x.roast : p.roasts[0]?.[0] };
    const s = lines.find((y) => sameLine(y, l)); if (s) s.qty = Math.min(99, s.qty + l.qty); else lines.push(l);
  }
  const price = (l) => catalog.get(l.slug).weights.find(([w]) => w === l.weight)?.[1] || 0;
  const opts = (sel, items, val) => { sel.innerHTML = ""; for (const [v, t] of items) sel.add(new Option(t, v, false, v === val)); };
  const fill = (node, l) => { if (catalog.get(l.slug).out) return; $("[data-qty]", node).textContent = l.qty; $('[data-step="-1"]', node).setAttribute("aria-disabled", String(l.qty <= 1)); $("[data-sum]", node).textContent = rub(price(l) * l.qty); $("[data-pick]", node).checked = !l.later; };
  const place = (node, l) => (catalog.get(l.slug).out ? gone : l.later ? later : list).append(node);
  for (const l of lines) {
    const p = catalog.get(l.slug), node = (p.out ? goneTpl : tpl).content.firstElementChild.cloneNode(true);
    const media = $(`[data-media="${l.slug}"]`)?.content.firstElementChild.cloneNode(true); if (media) $("[data-media-slot]", node).prepend(media);
    const nm = $("[data-name]", node); nm.textContent = p.name; nm.href = p.href;
    $("[data-remove]", node).setAttribute("aria-label", `Убрать из корзины: ${p.name}`);
    if (p.out) $("[data-similar]", node).href = `${p.href}#next`;
    else {
      const fav = $("[data-fav]", node); fav.dataset.fav = l.slug; fav.setAttribute("aria-label", `В избранное: ${p.name}`);
      $("[data-pick-label]", node).textContent = `В заказ: ${p.name}`;
      opts($('[data-opt="weight"]', node), p.weights.map(([w]) => [w, w]), l.weight);
      opts($('[data-opt="grind"]', node), p.grind.map((g) => [g, g]), l.grind);
      const roast = $('[data-opt="roast"]', node);
      p.roasts.length ? opts(roast, p.roasts.map(([u, t]) => [u, `${t} обжарка`.replace("Омни обжарка", "Омни")]), l.roast) : roast.closest(".opt").remove();
    }
    nodes.set(l, node); fill(node, l); place(node, l);
  }
  const free = Number($("[data-free]", panel).dataset.free), rate = Number(panel.dataset.earnRate) || 0, ship = $("[data-ship]", panel), shipPrice = Number(ship.dataset.price), beans = $("[data-use-beans]", panel), balance = Number(beans.dataset.balance) || 0;
  const sum = () => {
    const live = lines.filter((l) => !catalog.get(l.slug).out), chosen = live.filter((l) => !l.later);
    const n = chosen.reduce((s, l) => s + l.qty, 0), goods = chosen.reduce((s, l) => s + price(l) * l.qty, 0);
    const delivery = !n || goods >= free ? 0 : shipPrice, spent = beans.checked ? Math.min(balance, goods) : 0;
    const gr = $("[data-goods]", panel), br = $("[data-beans-row]", panel);
    gr.previousElementSibling.textContent = `${n} ${plural(n, "товар", "товара", "товаров")}`; gr.textContent = rub(goods);
    ship.textContent = n && goods >= free ? "Бесплатно" : rub(delivery); br.hidden = !spent; br.textContent = `−${rub(spent)}`;
    $("[data-total]", panel).textContent = rub(goods + delivery - spent); $("[data-earn]", panel).textContent = Math.round(goods * rate);
    $("[data-free-fill]", panel).style.width = `${Math.min(100, (goods / free) * 100)}%`;
    $("[data-free-text]", panel).textContent = !n ? `Бесплатно от ${rub(free)}` : goods >= free ? "Доставим бесплатно" : `До бесплатной ${rub(free - goods)}`;
    $("[data-cart-count]").textContent = lines.reduce((s, l) => s + l.qty, 0) || "";
    $("[data-cart-later]").hidden = !live.some((l) => l.later); $("[data-cart-gone-part]").hidden = !lines.some((l) => catalog.get(l.slug).out);
    all.checked = live.length > 0 && live.every((l) => !l.later); all.indeterminate = live.some((l) => l.later) && live.some((l) => !l.later);
    $("[data-cart-empty]").hidden = lines.length > 0; $(".bagbar").hidden = panel.hidden = !lines.length; list.hidden = !chosen.length;
    for (const a of $$("[data-checkout]", panel)) a.toggleAttribute("aria-disabled", !n);
  };
  const changed = () => { save(KEY, lines.map((l) => ({ ...l, price: price(l) }))); badge(); sum(); };
  const lineOf = (el) => { const n = el.closest("[data-bag-item]"); for (const [l, x] of nodes) if (x === n) return [l, n]; return []; };
  sum(); badge();
  document.addEventListener("click", (e) => {
    const step = e.target.closest(".bitem [data-step]"), rm = e.target.closest("[data-remove]");
    if (step && step.getAttribute("aria-disabled") !== "true") { const [l, n] = lineOf(step); l.qty = Math.min(99, Math.max(1, l.qty + Number(step.dataset.step))); fill(n, l); changed(); }
    else if (rm) { const [l, n] = lineOf(rm); lines.splice(lines.indexOf(l), 1); nodes.delete(l); n.remove(); changed(); toast(`${catalog.get(l.slug).name} — убран из корзины`); }
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches("[data-pick]")) { const [l, n] = lineOf(t); l.later = !t.checked; place(n, l); changed(); }
    else if (t.matches("[data-opt]")) {
      const [l, n] = lineOf(t); l[t.dataset.opt] = t.value;
      const twin = lines.find((x) => x !== l && sameLine(x, l));
      if (twin) { twin.qty = Math.min(99, twin.qty + l.qty); fill(nodes.get(twin), twin); lines.splice(lines.indexOf(l), 1); nodes.delete(l); n.remove(); } else fill(n, l);
      changed();
    } else if (t === all) { for (const [l, n] of nodes) if (!catalog.get(l.slug).out) { l.later = !all.checked; fill(n, l); place(n, l); } changed(); }
    else if (t === beans) sum();
  });
  $("[data-cart-clear]").addEventListener("click", () => { lines.length = 0; for (const n of nodes.values()) n.remove(); nodes.clear(); changed(); toast("Корзина пуста"); });
  panel.addEventListener("click", (e) => { if (e.target.closest("[data-checkout]")?.hasAttribute("aria-disabled")) { e.preventDefault(); toast("Отметьте кофе, который заказать"); } });
}

function initFavs() {
  const grid = $("[data-fav-grid]"); if (!grid) return;
  const cards = new Map($$("[data-card]", grid).map((c) => [c.dataset.slug, c])), sort = $("[data-fav-sort]"), name = (c) => $(".card__link", c)?.textContent.trim() || "";
  const show = () => {
    const fav = load(FAV, []).filter((s) => cards.has(s));
    const order = { date: [...fav].reverse(), cheap: [...fav].sort((a, b) => cards.get(a).dataset.price - cards.get(b).dataset.price), expensive: [...fav].sort((a, b) => cards.get(b).dataset.price - cards.get(a).dataset.price), name: [...fav].sort((a, b) => name(cards.get(a)).localeCompare(name(cards.get(b)), "ru")) }[sort.value] || fav;
    for (const [slug, c] of cards) c.toggleAttribute("data-out", !order.includes(slug));
    for (const slug of order) grid.append(cards.get(slug));
    $("[data-fav-count]").textContent = fav.length || ""; $("[data-fav-empty]").hidden = fav.length > 0; $("[data-fav-bar]").hidden = grid.hidden = !fav.length;
  };
  show(); sort.addEventListener("change", show);
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-fav]"); if (b) setTimeout(() => { show(); if (b.closest("[data-fav-grid]") && b.getAttribute("aria-pressed") === "false") toast(`${name(b.closest("[data-card]"))} — убран из избранного`); }); });
  $("[data-fav-clear]").addEventListener("click", () => { save(FAV, []); badge(); show(); toast("Избранное пусто"); });
  addEventListener("storage", (e) => { if (e.key === FAV) show(); });
}

function initCheckout() {
  const form = $("[data-checkout-step]"); if (!form) return;
  const CK = "qq-checkout", read = () => { try { return JSON.parse(sessionStorage.getItem(CK)) || {}; } catch { return {}; } };
  const write = (v) => { try { sessionStorage.setItem(CK, JSON.stringify(v)); } catch {} };
  const step = form.dataset.checkoutStep, data = read(), saved = data[step] || {}, next = () => { location.href = form.dataset.next + location.hash; };
  for (const el of form.elements) if (el.name && saved[el.name] != null) el.type === "radio" || el.type === "checkbox" ? (el.checked = [].concat(saved[el.name]).includes(el.value)) : (el.value = saved[el.name]);
  if (step === "signin") {
    const input = $("[data-signin-input]", form), label = $("[data-signin-label]", form), sw = $("[data-signin-switch]", form), typed = { email: saved.email || "", phone: saved.phone || "" };
    let email = !!saved.email && !saved.phone;
    const mode = () => {
      Object.assign(input, email ? { type: "email", name: "email", placeholder: "Ваш email", autocomplete: "email", inputMode: "email" } : { type: "tel", name: "phone", placeholder: "+7 123 456 78 90", autocomplete: "tel", inputMode: "tel" });
      label.textContent = email ? "Email" : "Телефон"; sw.textContent = email ? "Вход по телефону" : "Вход по Email"; input.value = typed[email ? "email" : "phone"];
    };
    mode(); input.addEventListener("input", () => { typed[email ? "email" : "phone"] = input.value; }); sw.addEventListener("click", () => { email = !email; mode(); input.focus(); });
    form.addEventListener("submit", (e) => {
      e.preventDefault(); const v = input.value.trim();
      if (!(email ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) : v.replace(/\D/g, "").length >= 10)) { toast(email ? "Проверьте email" : "Введите номер телефона, 10 цифр после +7"); input.focus(); return; }
      write({ ...data, signin: email ? { email: v } : { phone: v } }); next();
    });
    return;
  }
  if (step === "details") {
    const cells = $$("[data-gift-label]", form), s = data.signin || {};
    const setFor = (g) => { for (const c of cells) { $(".fcell__label", c).textContent = g ? c.dataset.giftLabel : c.dataset.selfLabel; $("input", c).placeholder = g ? c.dataset.giftHint : c.dataset.selfHint; } };
    if (location.hash === "#gift" && !saved.for) $('[data-for][value="gift"]', form).checked = true;
    const isGift = () => $("[data-for]:checked", form).value === "gift";
    if (!form.elements.email.value && s.email) form.elements.email.value = s.email;
    if (!form.elements.phone.value && s.phone && !isGift()) form.elements.phone.value = s.phone;
    setFor(isGift());
    form.addEventListener("change", (e) => {
      if (!e.target.matches("[data-for]")) return;
      setFor(e.target.value === "gift"); const ph = form.elements.phone;
      if (e.target.value === "gift" && s.phone && ph.value === s.phone) ph.value = "";
      if (e.target.value === "self" && s.phone && !ph.value) ph.value = s.phone;
    });
  }
  form.addEventListener("submit", (e) => {
    e.preventDefault(); if (!form.reportValidity()) return;
    const values = {}; for (const [k, v] of new FormData(form)) values[k] = k in values ? [].concat(values[k], v) : v;
    write({ ...data, [step]: values }); form.dataset.next ? next() : toast("Оформление заказа заработает вместе с магазином");
  });
}
