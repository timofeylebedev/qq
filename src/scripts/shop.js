// Core shop controls present across pages: navbar badges, add-to-bag forms, favourites toggle, newsletter.
import { $, $$, toast } from "./dom.js";
import { STORAGE_KEYS, loadLocal, saveLocal } from "./storage.js";
import { addBagItem, MAX_QTY } from "./shop-state.js";
import { clamp, rub } from "./util.js";

/** Sync navbar/tabbar bag counters and heart button pressed states from localStorage. */
export function syncBadges() {
  const bag = loadLocal(STORAGE_KEYS.bag, []);
  const totalQty = bag.reduce((sum, item) => sum + (Number(item?.qty) || 1), 0);
  const favs = loadLocal(STORAGE_KEYS.fav, []);

  for (const el of $$("[data-bag-count]")) {
    el.textContent = String(totalQty);
    el.hidden = totalQty === 0;
  }
  for (const btn of $$("[data-fav]")) {
    btn.setAttribute("aria-pressed", String(favs.includes(btn.dataset.fav)));
  }
}

function readBuyForm(form) {
  const checked = $('.buy__weights input:checked, input[name="weight"]:checked', form);
  const each = Number(checked?.dataset.price || 0);
  const qty = Number($("[data-qty]", form)?.textContent || 1);
  return { each, qty, total: each * qty, weight: checked?.value || "" };
}

function productNameOf(form) {
  const card = form.closest("[data-card]");
  if (card) return $(".card__link", card)?.textContent.trim() || "";
  return $("h1")?.textContent.trim() || "";
}

function updateBuyForm(form) {
  const info = readBuyForm(form);
  const addBtn = $(".buy__add", form);
  const minusBtn = $('[data-step="-1"]', form);

  for (const out of $$("[data-price-out]", form)) {
    out.textContent = rub(info.total);
  }
  if (addBtn?.hasAttribute("aria-label")) {
    const name = productNameOf(form);
    if (name) {
      addBtn.setAttribute("aria-label", `В корзину: ${name}, ${info.weight}, ${rub(info.total)}`);
    }
  }
  if (minusBtn) minusBtn.setAttribute("aria-disabled", String(info.qty <= 1));
}

export function initShop() {
  syncBadges();

  const query = new URLSearchParams(location.search);
  const buybar = $("[data-buybar]");
  if (buybar) {
    for (const field of ["grind", "roast"]) {
      const value = query.get(field);
      const radio = value && $$(`input[name="${field}"]`, buybar).find((r) => r.value === value);
      if (radio) radio.checked = true;
    }
  }

  for (const form of $$("[data-buy]")) {
    updateBuyForm(form);
    const select = $("[data-weight-select]", form);
    const weightCell = $(".buy__weights", form);

    select?.addEventListener("change", (e) => {
      e.stopPropagation();
      const matchingRadio = $$('input[type="radio"]', form).find((r) => r.value === select.value);
      if (matchingRadio && !matchingRadio.checked) {
        matchingRadio.checked = true;
        matchingRadio.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });

    form.addEventListener("change", () => {
      const checked = $('input[type="radio"]:checked', form);
      if (select && checked) select.value = checked.value;
      updateBuyForm(form);
    });

    weightCell?.addEventListener("click", (e) => {
      if (e.target.closest("label, input, select")) return;
      const radios = $$('input[type="radio"]', weightCell);
      const idx = radios.findIndex((r) => r.checked);
      const next = radios[(idx + 1) % radios.length];
      if (next && next !== radios[idx]) {
        next.checked = true;
        next.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });

    form.addEventListener("click", (e) => {
      const stepBtn = e.target.closest("[data-step]");
      if (!stepBtn || stepBtn.getAttribute("aria-disabled") === "true") return;
      const qtyEl = $("[data-qty]", form);
      if (!qtyEl) return;
      qtyEl.textContent = String(clamp(Number(qtyEl.textContent) + Number(stepBtn.dataset.step), 1, MAX_QTY));
      updateBuyForm(form);
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const info = readBuyForm(form);
      const data = new FormData(form);
      const nextBag = addBagItem(loadLocal(STORAGE_KEYS.bag, []), {
        slug: form.dataset.slug,
        weight: info.weight,
        grind: data.get("grind"),
        roast: data.get("roast"),
        qty: info.qty,
        price: info.each
      });
      saveLocal(STORAGE_KEYS.bag, nextBag);
      syncBadges();

      const title = productNameOf(form);
      toast(title ? `${title} — в корзине` : "В корзине");
      const addBtn = $(".buy__add", form);
      if (addBtn) {
        delete addBtn.dataset.added;
        void addBtn.offsetWidth;
        addBtn.dataset.added = "";
      }
    });
  }

  document.addEventListener("click", (e) => {
    const favBtn = e.target.closest("[data-fav]");
    if (!favBtn) return;
    const slug = favBtn.dataset.fav;
    const favs = new Set(loadLocal(STORAGE_KEYS.fav, []));
    const added = !favs.has(slug);
    if (added) favs.add(slug);
    else favs.delete(slug);
    saveLocal(STORAGE_KEYS.fav, [...favs]);
    syncBadges();
    dispatchEvent(new CustomEvent("qq:fav", { detail: { slug, added, button: favBtn } }));
  });

  for (const form of $$("[data-newsletter]")) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      toast("Спасибо! Подписка заработает вместе с магазином");
      form.reset();
    });
  }

  addEventListener("storage", syncBadges);
}
