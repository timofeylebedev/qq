// Favourites page controller (lazy-loaded on /favourites/).
import { $, $$, toast } from "./dom.js";
import { STORAGE_KEYS, loadLocal, saveLocal } from "./storage.js";
import { syncBadges } from "./shop.js";

export function initFavs() {
  const grid = $("[data-fav-grid]");
  if (!grid) return;

  const cards = new Map($$("[data-card]", grid).map((card) => [card.dataset.slug, card]));
  const sortSelect = $("[data-fav-sort]");
  const countEl = $("[data-fav-count]");
  const emptyEl = $("[data-fav-empty]");
  const barEl = $("[data-fav-bar]");

  const cardName = (card) => $(".card__link", card)?.textContent.trim() || "";

  const render = () => {
    const favs = loadLocal(STORAGE_KEYS.fav, []).filter((slug) => cards.has(slug));
    const sortMode = sortSelect?.value || "date";
    const sorters = {
      date: () => [...favs].reverse(),
      cheap: () => [...favs].sort((a, b) => Number(cards.get(a).dataset.price) - Number(cards.get(b).dataset.price)),
      expensive: () => [...favs].sort((a, b) => Number(cards.get(b).dataset.price) - Number(cards.get(a).dataset.price)),
      name: () => [...favs].sort((a, b) => cardName(cards.get(a)).localeCompare(cardName(cards.get(b)), "ru"))
    };
    const ordered = (sorters[sortMode] || (() => favs))();
    const visibleSet = new Set(ordered);

    for (const [slug, card] of cards) {
      card.toggleAttribute("data-out", !visibleSet.has(slug));
    }
    for (const slug of ordered) {
      grid.append(cards.get(slug));
    }

    if (countEl) countEl.textContent = favs.length ? String(favs.length) : "";
    if (emptyEl) emptyEl.hidden = favs.length > 0;
    if (barEl) barEl.hidden = !favs.length;
    grid.hidden = !favs.length;
  };

  render();
  sortSelect?.addEventListener("change", render);

  addEventListener("qq:fav", (e) => {
    render();
    const { added, button } = e.detail || {};
    if (!added && button?.closest("[data-fav-grid]")) {
      const name = cardName(button.closest("[data-card]"));
      toast(name ? `${name} — убран из избранного` : "Убран из избранного");
    }
  });

  $("[data-fav-clear]")?.addEventListener("click", () => {
    saveLocal(STORAGE_KEYS.fav, []);
    syncBadges();
    render();
    toast("Избранное пусто");
  });

  addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEYS.fav) render();
  });
}
