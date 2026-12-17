// Derived account model from data/account.json: orders, purchases, stats, countries, descriptors, beans, feedback state.
import { read, plural } from "./util.mjs";
import { askState, stateOf } from "../scripts/feedback.js";

const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const MSHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const BSHORT = ["Янв", "Фев", "Мар", "Апр", "Май", "Июнь", "Июль", "Авг", "Сен", "Окт", "Ноя", "Дек"];
export const dateShort = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MSHORT[d.getMonth()]}`; };
export const dateTime = (iso) => `${dateShort(iso)}, ${iso.slice(11, 16)}`;
export const monthOf = (iso) => MONTHS[new Date(iso).getMonth()];

const STATUS = { roasting: () => ["Ожидает обжарки", "now"], shipping: () => ["Передан в доставку", "now"], delivered: (o) => [`Доставлен ${dateShort(o.delivered)}`, "done"] };
const F = read("src/data/feedback.json");

export function account(products) {
  const a = read("data/account.json"), bySlug = new Map(products.map((p) => [p.slug, p]));
  const orders = a.orders.map((o) => {
    const items = o.items.map((it) => {
      const p = bySlug.get(it.slug);
      if (!p) throw new Error(`account.json: no coffee ${it.slug}`);
      const w = p.weights.find((x) => x.label === it.weight) || p.weights[0], roast = p.roasts.find((r) => r.use === it.roast) || p.roasts[0];
      return { ...it, p, price: w.price, sum: w.price * it.qty, roastText: roast?.level ? `${roast.level} обжарка` : roast?.use || "" };
    });
    const goods = items.reduce((s, x) => s + x.sum, 0), count = items.reduce((s, x) => s + x.qty, 0), spent = o.beansSpent || 0;
    const [statusText, statusKind] = STATUS[o.status](o);
    return { ...o, items, goods, count, total: goods + o.delivery.price - spent, spent, earned: Math.round(goods * a.beans.earn), statusText, statusKind, names: [...new Set(items.map((x) => x.p.name))] };
  });

  const seen = new Map();
  for (const o of orders) for (const it of o.items) {
    const s = seen.get(it.slug);
    if (s) s.count += it.qty; else seen.set(it.slug, { ...it, count: it.qty, order: o.id });
  }
  const purchases = [...seen.values()], coffees = purchases.map((x) => x.p);
  const lots = new Set(coffees.flatMap((p) => (p.composition.length ? p.composition.map((c) => c.lot) : [p.name])));
  const processes = new Set(coffees.flatMap((p) => p.processes)), q = Math.max(0, ...coffees.map((p) => p.q || 0));
  const stats = [[lots.size, plural(lots.size, "Лот", "Лота", "Лотов")], [processes.size, plural(processes.size, "Обработка", "Обработки", "Обработок")], [String(q).replace(".", ","), "Q максимум"]];

  const countries = new Map();
  for (const x of purchases) for (const c of x.p.countries) countries.set(c, (countries.get(c) || 0) + x.count);
  const allDesc = new Set(products.flatMap((p) => p.descriptors)), triedDesc = new Set(coffees.flatMap((p) => p.descriptors));

  const earned = orders.filter((o) => o.status === "delivered").map((o) => ({ o, amount: o.earned }));
  const spentList = orders.filter((o) => o.spent).map((o) => ({ o, amount: -o.spent }));
  const balance = a.beans.opening + earned.reduce((s, x) => s + x.amount, 0) + spentList.reduce((s, x) => s + x.amount, 0);
  const byMonth = new Map(a.beans.before);
  for (const x of earned) { const m = BSHORT[new Date(x.o.date).getMonth()]; byMonth.set(m, (byMonth.get(m) || 0) + x.amount); }
  const sorted = [...a.beans.levels].sort((x, y) => x[1] - y[1]);
  let i = 0; while (i + 1 < sorted.length && balance >= sorted[i + 1][1]) i++;
  const cur = sorted[i], nxt = sorted[i + 1];

  return {
    ...a, orders, purchases, coffees, stats,
    countries: [...countries].sort((x, y) => y[1] - x[1]),
    descriptors: { all: allDesc.size, tried: triedDesc.size },
    beans: { ...a.beans, balance, monthly: a.beans.months.map((m) => [m, byMonth.get(m) || 0]), level: cur[0], next: nxt ? { name: nxt[0], left: nxt[1] - balance, share: (balance - cur[1]) / (nxt[1] - cur[1]) } : null, earned, spent: spentList },
    fb: feedback(a, orders, purchases)
  };
}

export function feedback(a, orders, purchases) {
  const today = a.today || new Date().toISOString().slice(0, 10);
  const answers = (a.feedback?.answers || []).map((x) => {
    const it = orders.find((y) => y.id === x.order)?.items.find((i) => i.slug === x.slug);
    if (!it) throw new Error(`account.json feedback: order ${x.order} has no ${x.slug}`);
    return { ...x, roast: it.roast };
  });
  const first = [...orders].sort((x, y) => x.date.localeCompare(y.date))[0], bought = purchases.map((x) => x.slug);
  const lite = { today, first: first ? first.items.map((x) => x.slug) : [], bought, orders: orders.map((o) => ({ id: o.id, status: o.status, date: o.date, delivered: o.delivered || null, items: o.items.map((it) => ({ slug: it.slug, name: it.p.name, roast: it.roast, grind: it.grind })) })) };
  const S = stateOf(lite, answers, F);
  return { F, today, answers, lite, S, st: S.st, bought, asks: orders.map((o) => ({ id: o.id, ...askState(o, today, F) })) };
}
