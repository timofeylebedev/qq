// Derived account model from data/account.json: orders, purchases, stats, countries, descriptors, beans, feedback state.
import { plural, productMap, read } from "./util.mjs";
import { askState, stateOf } from "../scripts/feedback.js";

const MONTHS_NOM = [
  "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"
];
const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const BEANS_MONTHS = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июль", "Авг", "Сен", "Окт", "Ноя", "Дек"];

/** Parse an ISO date prefix (YYYY-MM-DD) strictly in UTC so local and CI builds never drift across timezones. */
const parseDateUTC = (iso) => new Date(String(iso).slice(0, 10) + "T00:00:00Z");

export const dateShort = (iso) => {
  const date = parseDateUTC(iso);
  return `${date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]}`;
};

export const dateTime = (iso) => `${dateShort(iso)}, ${String(iso).slice(11, 16)}`;
export const monthOf = (iso) => MONTHS_NOM[parseDateUTC(iso).getUTCMonth()];

const ORDER_STATUS = {
  roasting: () => ["Ожидает обжарки", "now"],
  shipping: () => ["Передан в доставку", "now"],
  delivered: (order) => [`Доставлен ${dateShort(order.delivered)}`, "done"]
};

const FEEDBACK_DATA = read("src/data/feedback.json");

export function account(products) {
  const raw = read("data/account.json");
  const bySlug = productMap(products);

  const orders = raw.orders.map((order) => {
    const items = order.items.map((item) => {
      const product = bySlug.get(item.slug);
      if (!product) throw new Error(`account.json: unknown coffee "${item.slug}"`);
      const weight = product.weights.find((w) => w.label === item.weight) || product.weights[0];
      const roast = product.roasts.find((r) => r.use === item.roast) || product.roasts[0];
      return {
        ...item,
        p: product,
        price: weight.price,
        sum: weight.price * item.qty,
        roastText: roast?.level ? `${roast.level} обжарка` : roast?.use || ""
      };
    });

    const goods = items.reduce((sum, x) => sum + x.sum, 0);
    const count = items.reduce((sum, x) => sum + x.qty, 0);
    const spent = order.beansSpent || 0;
    const [statusText, statusKind] = ORDER_STATUS[order.status](order);

    return {
      ...order,
      items,
      goods,
      count,
      total: goods + order.delivery.price - spent,
      spent,
      earned: Math.round(goods * raw.beans.earn),
      statusText,
      statusKind,
      names: [...new Set(items.map((x) => x.p.name))]
    };
  });

  const purchasesBySlug = new Map();
  for (const order of orders) {
    for (const item of order.items) {
      const prev = purchasesBySlug.get(item.slug);
      if (prev) prev.count += item.qty;
      else purchasesBySlug.set(item.slug, { ...item, count: item.qty, order: order.id });
    }
  }
  const purchases = [...purchasesBySlug.values()];
  const coffees = purchases.map((x) => x.p);

  const lots = new Set(coffees.flatMap((p) => (p.composition.length ? p.composition.map((c) => c.lot) : [p.name])));
  const processes = new Set(coffees.flatMap((p) => p.processes));
  const maxQ = Math.max(0, ...coffees.map((p) => p.q || 0));
  const stats = [
    [lots.size, plural(lots.size, "Лот", "Лота", "Лотов")],
    [processes.size, plural(processes.size, "Обработка", "Обработки", "Обработок")],
    [String(maxQ).replace(".", ","), "Q максимум"]
  ];

  const countryCounts = new Map();
  for (const item of purchases) {
    for (const country of item.p.countries) {
      countryCounts.set(country, (countryCounts.get(country) || 0) + item.count);
    }
  }

  const allDescriptors = new Set(products.flatMap((p) => p.descriptors));
  const triedDescriptors = new Set(coffees.flatMap((p) => p.descriptors));

  const earned = orders.filter((o) => o.status === "delivered").map((o) => ({ o, amount: o.earned }));
  const spentList = orders.filter((o) => o.spent).map((o) => ({ o, amount: -o.spent }));
  const balance =
    raw.beans.opening +
    earned.reduce((sum, x) => sum + x.amount, 0) +
    spentList.reduce((sum, x) => sum + x.amount, 0);

  const byMonth = new Map(raw.beans.before);
  for (const entry of earned) {
    const label = BEANS_MONTHS[parseDateUTC(entry.o.date).getUTCMonth()];
    byMonth.set(label, (byMonth.get(label) || 0) + entry.amount);
  }

  const levels = [...raw.beans.levels].sort((a, b) => a[1] - b[1]);
  let levelIdx = 0;
  while (levelIdx + 1 < levels.length && balance >= levels[levelIdx + 1][1]) levelIdx++;
  const currentLevel = levels[levelIdx];
  const nextLevel = levels[levelIdx + 1];

  return {
    ...raw,
    orders,
    purchases,
    coffees,
    stats,
    countries: [...countryCounts].sort((a, b) => b[1] - a[1]),
    descriptors: { all: allDescriptors.size, tried: triedDescriptors.size },
    beans: {
      ...raw.beans,
      balance,
      monthly: raw.beans.months.map((m) => [m, byMonth.get(m) || 0]),
      level: currentLevel[0],
      next: nextLevel
        ? {
            name: nextLevel[0],
            left: nextLevel[1] - balance,
            share: (balance - currentLevel[1]) / (nextLevel[1] - currentLevel[1])
          }
        : null,
      earned,
      spent: spentList
    },
    fb: buildAccountFeedback(raw, orders, purchases)
  };
}

export function buildAccountFeedback(raw, orders, purchases) {
  const today = raw.today || new Date().toISOString().slice(0, 10);
  const answers = (raw.feedback?.answers || []).map((ans) => {
    const item = orders.find((o) => o.id === ans.order)?.items.find((i) => i.slug === ans.slug);
    if (!item) throw new Error(`account.json feedback: order ${ans.order} has no ${ans.slug}`);
    return { ...ans, roast: item.roast };
  });

  const firstOrder = [...orders].sort((a, b) => a.date.localeCompare(b.date))[0];
  const bought = purchases.map((x) => x.slug);
  const lite = {
    today,
    first: firstOrder ? firstOrder.items.map((x) => x.slug) : [],
    bought,
    orders: orders.map((o) => ({
      id: o.id,
      status: o.status,
      date: o.date,
      delivered: o.delivered || null,
      items: o.items.map((item) => ({ slug: item.slug, name: item.p.name, roast: item.roast, grind: item.grind }))
    }))
  };
  const S = stateOf(lite, answers, FEEDBACK_DATA);
  return {
    F: FEEDBACK_DATA,
    today,
    answers,
    lite,
    S,
    st: S.st,
    bought,
    asks: orders.map((o) => ({ id: o.id, ...askState(o, today, FEEDBACK_DATA) }))
  };
}
