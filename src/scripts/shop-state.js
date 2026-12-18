// Pure shop state helpers: bag normalization, deduplication, totals, and checkout validation.
import { clamp } from "./util.js";

export const MAX_QTY = 99;

export const sameBagLine = (a, b) =>
  a.slug === b.slug &&
  a.weight === b.weight &&
  (a.grind || null) === (b.grind || null) &&
  (a.roast || null) === (b.roast || null) &&
  !!a.later === !!b.later;

/** Add an item to the raw bag array, merging identical lines and clamping quantity to 1..99. */
export function addBagItem(bag, item) {
  const entry = {
    slug: item.slug,
    weight: item.weight,
    grind: item.grind || null,
    roast: item.roast || null,
    qty: clamp(Number(item.qty) || 1, 1, MAX_QTY),
    price: Number(item.price) || 0,
    later: !!item.later
  };
  const next = bag.map((line) => ({ ...line }));
  const existing = next.find((line) => sameBagLine(line, entry));
  if (existing) {
    existing.qty = clamp((Number(existing.qty) || 1) + entry.qty, 1, MAX_QTY);
    if (entry.price) existing.price = entry.price;
  } else {
    next.push(entry);
  }
  return next;
}

/** Normalize raw stored bag entries against the current catalog, merging duplicates and clamping quantities. */
export function normalizeBag(rawBag, catalogBySlug) {
  const lines = [];
  for (const item of Array.isArray(rawBag) ? rawBag : []) {
    const product = catalogBySlug.get(item?.slug);
    if (!product) continue;
    const weight = product.weights.some(([w]) => w === item.weight) ? item.weight : product.weights[0]?.[0];
    const grind = product.grind.includes(item.grind) ? item.grind : product.grind[0];
    const roast = product.roasts.some(([u]) => u === item.roast) ? item.roast : product.roasts[0]?.[0] ?? null;
    const normalized = {
      slug: item.slug,
      qty: clamp(Number(item.qty) || 1, 1, MAX_QTY),
      later: !!item.later,
      weight,
      grind,
      roast
    };
    const existing = lines.find((line) => sameBagLine(line, normalized));
    if (existing) existing.qty = clamp(existing.qty + normalized.qty, 1, MAX_QTY);
    else lines.push(normalized);
  }
  return lines;
}

/** Compute unit price for a normalized cart line from the catalog map. */
export function linePrice(line, catalogBySlug) {
  const product = catalogBySlug.get(line.slug);
  return product?.weights.find(([w]) => w === line.weight)?.[1] || 0;
}

/** Compute cart summary totals (selected goods, delivery fee, beans discount, progress bar). */
export function summarizeCart(lines, catalogBySlug, { freeFrom, shipPrice, useBeans, beansBalance, earnRate }) {
  const live = lines.filter((line) => !catalogBySlug.get(line.slug)?.out);
  const chosen = live.filter((line) => !line.later);
  const totalCount = lines.reduce((sum, line) => sum + line.qty, 0);
  const chosenCount = chosen.reduce((sum, line) => sum + line.qty, 0);
  const goods = chosen.reduce((sum, line) => sum + linePrice(line, catalogBySlug) * line.qty, 0);
  const freeDelivery = chosenCount > 0 && freeFrom > 0 && goods >= freeFrom;
  const delivery = !chosenCount || freeDelivery ? 0 : shipPrice;
  const spentBeans = useBeans ? Math.min(beansBalance, goods) : 0;
  const total = goods + delivery - spentBeans;
  const earnBeans = Math.round(goods * earnRate);
  const freeProgress = freeFrom > 0 ? Math.min(100, (goods / freeFrom) * 100) : 100;
  const toFree = Math.max(0, freeFrom - goods);

  return {
    live,
    chosen,
    totalCount,
    chosenCount,
    goods,
    freeDelivery,
    delivery,
    spentBeans,
    total,
    earnBeans,
    freeProgress,
    toFree,
    hasLater: live.some((line) => line.later),
    hasGone: lines.some((line) => catalogBySlug.get(line.slug)?.out),
    allChosen: live.length > 0 && live.every((line) => !line.later),
    someChosen: live.some((line) => line.later) && live.some((line) => !line.later)
  };
}

/** Validate Russian phone input: expects 10 local digits (or 11 digits starting with 7/8). */
export function isValidPhone(input) {
  const digits = String(input || "").replace(/\D/g, "");
  if (digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"))) return true;
  if (digits.length === 10 && !String(input || "").trim().startsWith("+7")) return true;
  return false;
}

/** Basic email format check for static checkout sign-in. */
export function isValidEmail(input) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(input || "").trim());
}
