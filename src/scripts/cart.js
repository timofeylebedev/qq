// Cart page controller (lazy-loaded on /cart/): normalized lines, options, totals, cross-tab sync.
import { $, $$, toast } from "./dom.js";
import { STORAGE_KEYS, loadLocal, saveLocal } from "./storage.js";
import { linePrice, MAX_QTY, normalizeBag, sameBagLine, summarizeCart } from "./shop-state.js";
import { syncBadges } from "./shop.js";
import { clamp, plural, rub } from "./util.js";

function populateSelect(select, options, selectedValue) {
  select.replaceChildren();
  for (const [value, label] of options) {
    select.add(new Option(label, value, false, value === selectedValue));
  }
}

export function initCart() {
  const listEl = $("[data-cart-list]");
  const catalogScript = $("[data-catalog]");
  if (!listEl || !catalogScript) return;

  const catalog = new Map(JSON.parse(catalogScript.textContent).map((item) => [item.slug, item]));
  const itemTpl = $("[data-cart-item]");
  const goneTpl = $("[data-cart-gone]");
  const laterList = $("[data-cart-later-list]");
  const goneList = $("[data-cart-gone-list]");
  const panel = $("[data-cart-summary]");
  const selectAll = $("[data-cart-all]");
  const shipEl = $("[data-ship]", panel);
  const beansToggle = $("[data-use-beans]", panel);

  const freeFrom = Number($("[data-free]", panel)?.dataset.free) || 0;
  const earnRate = Number(panel.dataset.earnRate) || 0;
  const shipPrice = Number(shipEl?.dataset.price) || 0;
  const beansBalance = Number(beansToggle?.dataset.balance) || 0;

  let lines = [];
  const nodeByLine = new Map();

  const updateRowDom = (node, line) => {
    if (catalog.get(line.slug)?.out) return;
    $("[data-qty]", node).textContent = String(line.qty);
    $('[data-step="-1"]', node).setAttribute("aria-disabled", String(line.qty <= 1));
    $("[data-sum]", node).textContent = rub(linePrice(line, catalog) * line.qty);
    $("[data-pick]", node).checked = !line.later;
  };

  const placeRow = (node, line) => {
    const bucket = catalog.get(line.slug)?.out ? goneList : line.later ? laterList : listEl;
    bucket.append(node);
  };

  const renderRow = (line) => {
    const product = catalog.get(line.slug);
    const node = (product.out ? goneTpl : itemTpl).content.firstElementChild.cloneNode(true);
    const media = $(`[data-media="${CSS.escape(line.slug)}"]`)?.content.firstElementChild.cloneNode(true);
    if (media) $("[data-media-slot]", node).prepend(media);

    const nameLink = $("[data-name]", node);
    nameLink.textContent = product.name;
    nameLink.href = product.href;
    $("[data-remove]", node).setAttribute("aria-label", `Убрать из корзины: ${product.name}`);

    if (product.out) {
      $("[data-similar]", node).href = `${product.href}#next`;
    } else {
      const favBtn = $("[data-fav]", node);
      favBtn.dataset.fav = line.slug;
      favBtn.setAttribute("aria-label", `В избранное: ${product.name}`);
      $("[data-pick-label]", node).textContent = `В заказ: ${product.name}`;

      populateSelect($('[data-opt="weight"]', node), product.weights.map(([w]) => [w, w]), line.weight);
      populateSelect($('[data-opt="grind"]', node), product.grind.map((g) => [g, g]), line.grind);
      const roastSelect = $('[data-opt="roast"]', node);
      if (product.roasts.length) {
        populateSelect(
          roastSelect,
          product.roasts.map(([u, label]) => [u, `${label} обжарка`.replace("Омни обжарка", "Омни")]),
          line.roast
        );
      } else {
        roastSelect.closest(".opt")?.remove();
      }
    }

    nodeByLine.set(line, node);
    updateRowDom(node, line);
    placeRow(node, line);
  };

  const renderSummary = () => {
    const summary = summarizeCart(lines, catalog, {
      freeFrom,
      shipPrice,
      useBeans: !!beansToggle?.checked,
      beansBalance,
      earnRate
    });

    const goodsEl = $("[data-goods]", panel);
    const beansRow = $("[data-beans-row]", panel);
    goodsEl.previousElementSibling.textContent = `${summary.chosenCount} ${plural(summary.chosenCount, "товар", "товара", "товаров")}`;
    goodsEl.textContent = rub(summary.goods);
    shipEl.textContent = summary.freeDelivery ? "Бесплатно" : rub(summary.delivery);
    beansRow.hidden = !summary.spentBeans;
    beansRow.textContent = `−${rub(summary.spentBeans)}`;
    $("[data-total]", panel).textContent = rub(summary.total);
    $("[data-earn]", panel).textContent = String(summary.earnBeans);
    $("[data-free-fill]", panel).style.width = `${summary.freeProgress}%`;
    $("[data-free-text]", panel).textContent = !summary.chosenCount
      ? `Бесплатно от ${rub(freeFrom)}`
      : summary.freeDelivery
        ? "Доставим бесплатно"
        : `До бесплатной ${rub(summary.toFree)}`;

    $("[data-cart-count]").textContent = summary.totalCount ? String(summary.totalCount) : "";
    $("[data-cart-later]").hidden = !summary.hasLater;
    $("[data-cart-gone-part]").hidden = !summary.hasGone;
    selectAll.checked = summary.allChosen;
    selectAll.indeterminate = summary.someChosen;
    $("[data-cart-empty]").hidden = lines.length > 0;
    const bagbar = $(".bagbar");
    if (bagbar) bagbar.hidden = !lines.length;
    panel.hidden = !lines.length;
    listEl.hidden = !summary.chosen.length;

    for (const link of $$("[data-checkout]", panel)) {
      link.toggleAttribute("aria-disabled", !summary.chosenCount);
    }
  };

  const persist = () => {
    saveLocal(
      STORAGE_KEYS.bag,
      lines.map((line) => ({ ...line, price: linePrice(line, catalog) }))
    );
    syncBadges();
    renderSummary();
  };

  const hydrateFromStorage = (saveNormalized = false) => {
    listEl.replaceChildren();
    laterList.replaceChildren();
    goneList.replaceChildren();
    nodeByLine.clear();
    const raw = loadLocal(STORAGE_KEYS.bag, []);
    lines = normalizeBag(raw, catalog);
    for (const line of lines) renderRow(line);
    if (saveNormalized && lines.length !== raw.length) {
      saveLocal(
        STORAGE_KEYS.bag,
        lines.map((line) => ({ ...line, price: linePrice(line, catalog) }))
      );
    }
    renderSummary();
    syncBadges();
  };

  const entryOf = (el) => {
    const row = el.closest("[data-bag-item]");
    if (!row) return null;
    for (const [line, node] of nodeByLine) {
      if (node === row) return { line, node };
    }
    return null;
  };

  hydrateFromStorage(true);

  document.addEventListener("click", (e) => {
    const stepBtn = e.target.closest(".bitem [data-step]");
    if (stepBtn && stepBtn.getAttribute("aria-disabled") !== "true") {
      const found = entryOf(stepBtn);
      if (!found) return;
      found.line.qty = clamp(found.line.qty + Number(stepBtn.dataset.step), 1, MAX_QTY);
      updateRowDom(found.node, found.line);
      persist();
      return;
    }

    const removeBtn = e.target.closest("[data-remove]");
    if (removeBtn) {
      const found = entryOf(removeBtn);
      if (!found) return;
      const idx = lines.indexOf(found.line);
      if (idx >= 0) lines.splice(idx, 1);
      nodeByLine.delete(found.line);
      found.node.remove();
      persist();
      const name = catalog.get(found.line.slug)?.name;
      toast(name ? `${name} — убран из корзины` : "Убран из корзины");
    }
  });

  document.addEventListener("change", (e) => {
    const target = e.target;
    if (target.matches("[data-pick]")) {
      const found = entryOf(target);
      if (!found) return;
      found.line.later = !target.checked;
      placeRow(found.node, found.line);
      persist();
    } else if (target.matches("[data-opt]")) {
      const found = entryOf(target);
      if (!found) return;
      found.line[target.dataset.opt] = target.value;
      const twin = lines.find((other) => other !== found.line && sameBagLine(other, found.line));
      if (twin) {
        twin.qty = clamp(twin.qty + found.line.qty, 1, MAX_QTY);
        updateRowDom(nodeByLine.get(twin), twin);
        const idx = lines.indexOf(found.line);
        if (idx >= 0) lines.splice(idx, 1);
        nodeByLine.delete(found.line);
        found.node.remove();
      } else {
        updateRowDom(found.node, found.line);
      }
      persist();
    } else if (target === selectAll) {
      for (const [line, node] of nodeByLine) {
        if (!catalog.get(line.slug)?.out) {
          line.later = !selectAll.checked;
          updateRowDom(node, line);
          placeRow(node, line);
        }
      }
      persist();
    } else if (target === beansToggle) {
      renderSummary();
    }
  });

  $("[data-cart-clear]")?.addEventListener("click", () => {
    lines = [];
    for (const node of nodeByLine.values()) node.remove();
    nodeByLine.clear();
    persist();
    toast("Корзина пуста");
  });

  panel.addEventListener("click", (e) => {
    if (e.target.closest("[data-checkout]")?.hasAttribute("aria-disabled")) {
      e.preventDefault();
      toast("Отметьте кофе, который заказать");
    }
  });

  addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEYS.bag) hydrateFromStorage(false);
  });
}
