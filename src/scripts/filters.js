// Catalog filters, sorting, URL state, live option counts, and "Для вас" saved taste integration.
import { $, $$, focusFrom } from "./dom.js";
import { riseGrid } from "./rise.js";
import { rank, nearOf, roastMiss, forYou } from "./choose.js";
import { loadTaste, loadFeedback } from "./storage.js";
import { cap } from "./util.js";

const ROAST_LABEL = { Эспрессо: "под эспрессо", Фильтр: "под фильтр" };
const GRIND_LABEL = {
  "В зернах": "в зёрнах",
  Эспрессо: "помол для эспрессо",
  Фильтр: "помол для фильтра",
  Турка: "помол для турки"
};
const MULTI_FIELDS = ["taste", "country", "process", "type", "line", "chip"];
const SOON_TABS = {
  kaskara: "появится каскара",
  dripy: "появятся дрипы",
  sety: "появятся сеты",
  merch: "появится мерч"
};

/** Reorder grid children only when the target sequence actually differs from current DOM order. */
function syncGridOrder(grid, desiredNodes) {
  const current = grid.children;
  let same = current.length === desiredNodes.length;
  if (same) {
    for (let i = 0; i < desiredNodes.length; i++) {
      if (current[i] !== desiredNodes[i]) {
        same = false;
        break;
      }
    }
  }
  if (!same) grid.append(...desiredNodes);
}

export function initFilters() {
  const form = $("[data-filters]");
  const grid = $("[data-grid]");
  const dataScript = document.getElementById("choose-data");
  if (!form || !grid || !dataScript) return;

  const data = JSON.parse(dataScript.textContent);
  const heads = Object.fromEntries($$("[data-head]", grid).map((h) => [h.dataset.head, h]));
  const soonBanner = $("[data-soon]");
  const soonWhat = $("[data-soon-what]");
  const resetBtn = $("[data-reset]", form);
  const statusEl = $("[data-status]");

  const axisIds = data.axes.map((a) => a.id);
  const defaults = { sort: "popular", method: "", ...Object.fromEntries(axisIds.map((id) => [id, ""])) };

  const coffeeBySlug = new Map(data.coffees.map((c) => [c.slug, c]));
  const coffees = $$("[data-card]", grid)
    .map((el) => {
      const model = coffeeBySlug.get(el.dataset.slug);
      const link = $(".card__link", el);
      if (!model || !link) return null;
      return {
        ...model,
        el,
        price: Number(el.dataset.price),
        created: el.dataset.created || "",
        href: link.getAttribute("href"),
        link,
        tag: $("[data-tag]", el),
        setInputs: Object.fromEntries($$("[data-set]", el).map((inp) => [inp.dataset.set, inp]))
      };
    })
    .filter(Boolean);

  const defaultOrder = new Map(coffees.map((c, idx) => [c, idx]));
  const dist = (a, b) => data.dist[a.i][b.i];

  const feedback = loadFeedback();
  const youWrap = $("[data-you]", form);
  const youCheckbox = youWrap ? $("input", youWrap) : null;
  let forYouSet = null;

  const updateForYou = (taste) => {
    const moved = feedback?.region?.center && feedback.region.spread ? feedback.region : null;
    forYouSet = taste
      ? forYou(data.coffees, moved || taste.region, {
          picks: taste.picks.map((p) => p.slug),
          method: taste.answers.method
        })
      : null;
    if (youWrap) youWrap.hidden = !taste;
    if (youCheckbox) {
      youCheckbox.disabled = !taste;
      if (!taste) youCheckbox.checked = false;
    }
  };
  updateForYou(loadTaste());

  const readFormState = () => {
    const fd = new FormData(form);
    const s = {
      sort: fd.get("sort") || "popular",
      method: fd.get("method") || "",
      min: fd.get("min") ? Number(fd.get("min")) : null,
      max: fd.get("max") ? Number(fd.get("max")) : null
    };
    for (const axisId of axisIds) s[axisId] = fd.get(axisId) || "";
    for (const key of MULTI_FIELDS) s[key] = fd.getAll(key);
    return s;
  };

  const hydrateFromUrl = () => {
    const query = new URLSearchParams(location.search);
    for (const field of form.elements) {
      if (!field.name) continue;
      if (field.type === "checkbox") {
        field.checked = query.getAll(field.name).includes(field.value);
      } else if (field.type === "radio") {
        field.checked = (query.get(field.name) ?? defaults[field.name] ?? "") === field.value;
      } else if (field.type !== "submit" && field.type !== "reset") {
        field.value = query.get(field.name) || "";
      }
    }
  };

  const ownParamNames = new Set([...form.elements].map((el) => el.name).filter(Boolean));
  const writeUrl = (push) => {
    const query = new URLSearchParams(location.search);
    for (const key of ownParamNames) query.delete(key);
    for (const [key, value] of new FormData(form)) {
      if (value !== "" && defaults[key] !== value) query.append(key, value);
    }
    const qs = query.toString();
    const nextUrl = location.pathname + (qs ? `?${qs}` : "") + location.hash;
    if (nextUrl !== location.pathname + location.search + location.hash) {
      history[push ? "pushState" : "replaceState"](null, "", nextUrl);
    }
  };

  const emptyMiss = () => "";
  const buildConditions = (state) => {
    const list = [];
    if (state.method) {
      list.push({ id: "method", method: true, test: (c) => !!c.methods[state.method]?.ok, miss: roastMiss });
    }
    for (const axis of data.axes) {
      if (!state[axis.id]) continue;
      const side = axis[state[axis.id] === "low" ? "low" : "high"];
      list.push({
        id: axis.id,
        test: (c) => c.axes[axis.id] === state[axis.id],
        miss: emptyMiss,
        near: (c) => nearOf(c, side)
      });
    }
    if (state.taste.length) {
      list.push({ id: "taste", test: (c) => state.taste.some((t) => c.tastes.includes(t)), miss: emptyMiss });
    }
    for (const chipId of state.chip) {
      if (chipId === "you") {
        if (forYouSet) list.push({ id: "chip-you", test: (c) => forYouSet.has(c.slug), miss: emptyMiss });
        continue;
      }
      const chip = data.chips.find((x) => x.id === chipId);
      if (chip) {
        list.push({
          id: `chip-${chipId}`,
          test: (c) => c.chips.includes(chipId),
          miss: emptyMiss,
          near: (c) => nearOf(c, chip)
        });
      }
    }
    for (const key of ["type", "line"]) {
      if (state[key].length) list.push({ id: key, test: (c) => state[key].includes(c[key]), miss: emptyMiss });
    }
    if (state.country.length) {
      list.push({ id: "country", test: (c) => state.country.some((x) => c.countries.includes(x)), miss: emptyMiss });
    }
    if (state.process.length) {
      list.push({ id: "process", test: (c) => state.process.some((x) => c.processes.includes(x)), miss: emptyMiss });
    }
    if (state.min != null || state.max != null) {
      const lo = state.min ?? 0;
      const hi = state.max ?? Infinity;
      list.push({
        id: "price",
        test: (c) => c.price >= lo && c.price <= hi,
        miss: emptyMiss,
        near: (c) => (c.price < lo ? lo - c.price : c.price - hi) / 100
      });
    }
    return list;
  };

  const countExact = (state) => {
    const conds = buildConditions(state);
    return coffees.filter((c) => !c.out && conds.every((cond) => cond.test(c))).length;
  };

  const SORTERS = {
    popular: (a, b) => defaultOrder.get(a) - defaultOrder.get(b),
    new: (a, b) => b.created.localeCompare(a.created) || defaultOrder.get(a) - defaultOrder.get(b),
    soft: (a, b) => a.coded.acidity - b.coded.acidity || b.coded.density - a.coded.density || defaultOrder.get(a) - defaultOrder.get(b),
    bright: (a, b) => b.coded.acidity - a.coded.acidity || a.coded.density - b.coded.density || defaultOrder.get(a) - defaultOrder.get(b),
    expensive: (a, b) => b.price - a.price || defaultOrder.get(a) - defaultOrder.get(b),
    cheap: (a, b) => a.price - b.price || defaultOrder.get(a) - defaultOrder.get(b)
  };

  function apply(push) {
    const state = readFormState();
    const conditions = buildConditions(state);
    const ranked = rank([...coffees].sort(SORTERS[state.sort] || SORTERS.popular), conditions, { dist });
    const hasFilter = conditions.length > 0;
    const method = state.method && data.methods.find((m) => m.id === state.method);
    const nearCoffees = ranked.near.map((entry) => entry.c);
    const shown = !hasFilter ? [...ranked.exact, ...ranked.rest] : ranked.empty ? nearCoffees : ranked.exact;
    const shownSet = new Set(shown);
    const exactSet = new Set(ranked.exact);

    const hidden = coffees.filter((c) => !shownSet.has(c));
    const orderedNodes = [
      ...(hasFilter && ranked.empty ? [heads.exact, heads.near, ...nearCoffees.map((c) => c.el)] : [...shown.map((c) => c.el), heads.exact, heads.near]),
      ...hidden.map((c) => c.el)
    ].filter(Boolean);
    syncGridOrder(grid, orderedNodes);

    for (const c of coffees) {
      c.el.toggleAttribute("data-out", !shownSet.has(c));
    }

    if (heads.exact) {
      heads.exact.hidden = !hasFilter || !ranked.empty;
      heads.exact.textContent = "Точно таких нет";
    }
    if (heads.near) {
      heads.near.hidden = !hasFilter || !ranked.empty || !nearCoffees.length;
    }

    let largeSlots = !hasFilter && state.sort === "popular" ? 4 : 0;
    for (const c of shown) {
      c.el.classList.toggle("card--half", largeSlots > 0);
      c.el.classList.toggle("card--third", largeSlots <= 0);
      largeSlots--;

      const fitInfo = method && c.methods[method.id];
      const fits = !!(fitInfo && fitInfo.ok);
      const line =
        fits && exactSet.has(c)
          ? `${fitInfo.omni ? "Омни-обжарка" : `Обжарка ${ROAST_LABEL[fitInfo.roast]}`} · ${GRIND_LABEL[fitInfo.grind]}`
          : "";
      if (c.tag) {
        c.tag.textContent = line;
        c.tag.hidden = !line;
      }
      if (c.setInputs.roast) c.setInputs.roast.value = fits ? fitInfo.roast : "";
      if (c.setInputs.grind) c.setInputs.grind.value = fits ? fitInfo.grind : "";
      c.link.setAttribute(
        "href",
        fits ? `${c.href}?${new URLSearchParams({ roast: fitInfo.roast, grind: fitInfo.grind })}` : c.href
      );
    }

    const previewCount = (name, value) =>
      countExact(
        name === "chip"
          ? { ...state, chip: [...new Set([...state.chip, value])] }
          : name === "method" || axisIds.includes(name)
            ? { ...state, [name]: value }
            : { ...state, [name]: [value] }
      );

    for (const input of $$("input[name]", form)) {
      const label = input.closest("label");
      const countBadge = label && $("[data-n]", label);
      if (!countBadge && !label?.classList.contains("check")) continue;
      const n = previewCount(input.name, input.value);
      if (countBadge) countBadge.textContent = String(n);
      label.toggleAttribute("data-none", n === 0);
    }

    for (const cell of $$("[data-filter]", form)) {
      const valueEl = $("[data-filter-value]", cell);
      const filterId = cell.dataset.filter;
      const picked = $$("input:checked", cell)
        .filter((inp) => inp.value)
        .map((inp) => inp.closest("label")?.querySelector("span")?.textContent || "")
        .filter(Boolean);
      const nums = $$('input[type="number"]', cell).map((inp) => inp.value);

      let text = valueEl.dataset.all;
      let active = false;
      if (filterId === "price") {
        if (nums[0] || nums[1]) {
          text = `${nums[0] || "…"} — ${nums[1] || "…"}`;
          active = true;
        }
      } else if (filterId === "sort" || filterId === "method") {
        text = picked[0] || text;
        active = filterId === "sort" ? state.sort !== "popular" : !!state.method;
      } else if (picked.length) {
        text = picked
          .map((label, idx) => (idx && filterId !== "country" && filterId !== "features" ? label.toLowerCase() : cap(label)))
          .join(", ");
        active = true;
      }
      valueEl.textContent = text;
      cell.toggleAttribute("data-active", active);
    }

    if (resetBtn) resetBtn.hidden = !hasFilter && state.sort === "popular";
    if (push === true && statusEl) {
      statusEl.textContent = !hasFilter
        ? `Все ${ranked.exact.length} кофе`
        : ranked.empty
          ? `Точно таких нет. Похожих: ${nearCoffees.length}`
          : `Подходят ${ranked.exact.length}`;
    }
    writeUrl(push === true);
  }

  const syncTab = () => {
    const hashId = location.hash.slice(1) || "all";
    const soonText = SOON_TABS[hashId];
    for (const tab of $$(".tab")) tab.removeAttribute("aria-current");
    const activeId = soonText || hashId === "kofe" ? hashId : "all";
    $(`.tab[data-tab="${CSS.escape(activeId)}"]`)?.setAttribute("aria-current", "page");
    grid.hidden = form.hidden = !!soonText;
    if (soonBanner) soonBanner.hidden = !soonText;
    if (soonText && soonWhat) soonWhat.textContent = soonText;
  };

  const gridAnimator = riseGrid(grid);
  const onFilterChange = (push) => {
    apply(push);
    gridAnimator.deal();
  };

  let priceTypingTimer = 0;
  form.addEventListener("change", (e) => {
    if (e.target.type !== "number") onFilterChange(true);
  });
  form.addEventListener("input", (e) => {
    if (e.target.type !== "number") return;
    apply(!priceTypingTimer);
    clearTimeout(priceTypingTimer);
    priceTypingTimer = setTimeout(() => {
      priceTypingTimer = 0;
    }, 800);
  });
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("reset", () => {
    setTimeout(() => {
      onFilterChange(true);
      focusFrom($(".filter summary", form));
    });
  });

  addEventListener("hashchange", syncTab);
  addEventListener("popstate", () => {
    hydrateFromUrl();
    apply(false);
  });

  addEventListener("qq:taste", (e) => {
    const taste = e.detail?.taste;
    if (!taste) return;
    updateForYou(taste);
    if (!e.detail.show) {
      apply(false);
      return;
    }
    for (const field of form.elements) {
      if (field.type === "checkbox") field.checked = false;
      else if (field.type === "radio") field.checked = (defaults[field.name] ?? "") === field.value;
      else if (field.type === "number") field.value = "";
    }
    if (youCheckbox) youCheckbox.checked = true;
    const methodId = taste.answers.method;
    const methodRadio =
      methodId && methodId !== "none" && $(`input[name="method"][value="${CSS.escape(methodId)}"]`, form);
    if (methodRadio) methodRadio.checked = true;
    onFilterChange(true);
  });

  hydrateFromUrl();
  apply(false);
  syncTab();
}
