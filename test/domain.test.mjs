// Unit tests for pure client/shared domain modules (util, taste, choose, quiz, feedback, roast, shop-state).
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { and, cap, clamp, esc, fill, formatDayUTC, plural, rub, tasteWords } from "../src/scripts/util.js";
import { distance, familyMatrix, fit, processGap, START, update } from "../src/scripts/taste.js";
import { clearance, layout, meets, methodFit, rank } from "../src/scripts/choose.js";
import { result as quizResult } from "../src/scripts/quiz.js";
import { askState, replyHtml, weightOf } from "../src/scripts/feedback.js";
import { formatRoastState, nextRoast } from "../src/scripts/roast-schedule.js";
import { addBagItem, isValidEmail, isValidPhone, normalizeBag, summarizeCart } from "../src/scripts/shop-state.js";
import { readJson } from "../build/lib.mjs";

describe("src/scripts/util.js", () => {
  it("handles Russian plurals including teens and negative values", () => {
    assert.equal(plural(1, "товар", "товара", "товаров"), "товар");
    assert.equal(plural(2, "товар", "товара", "товаров"), "товара");
    assert.equal(plural(5, "товар", "товара", "товаров"), "товаров");
    assert.equal(plural(11, "товар", "товара", "товаров"), "товаров");
    assert.equal(plural(21, "товар", "товара", "товаров"), "товар");
    assert.equal(plural(-3, "товар", "товара", "товаров"), "товара");
  });

  it("escapes HTML special characters and formats rubles and UTC dates", () => {
    assert.equal(esc('<a href="x">&'), "&lt;a href=&quot;x&quot;&gt;&amp;");
    assert.equal(rub(null), "—");
    assert.ok(rub(1180).endsWith("\u00a0₽"));
    assert.equal(formatDayUTC("2026-10-05T23:30:00Z"), "5 октября");
    assert.equal(and(["яблоко", "груша", "слива"]), "яблоко, груша и слива");
    assert.equal(clamp(10, 0, 5), 5);
    assert.equal(cap("кофе"), "Кофе");
    assert.equal(fill("Привет, {name}!", { name: "Тим" }), "Привет, Тим!");
  });

  it("returns empty string rather than bare period when tasteWords has no traits or descriptors", () => {
    const text = tasteWords(
      { coded: { acidity: 1, density: 1 }, position: { unusual: 0 }, descriptors: [] },
      { acidity: [], body: [], unusual: [] }
    );
    assert.equal(text, "");
  });
});

describe("src/scripts/taste.js", () => {
  it("guards zero spread and missing similarity matrix in fit()", () => {
    const val = fit(
      { center: { bright: 2, body: 3, unusual: 0 }, spread: { bright: 0, body: 0, unusual: 0 }, flavour: { cocoa: 1 } },
      { bright: 2, body: 3, unusual: 0, flavour: { cocoa: 1 } },
      null
    );
    assert.equal(val, 0);
  });

  it("ignores unrecognized answer values in update()", () => {
    const next = update(START, { bright: 4, body: 2, unusual: 1 }, { bright: "invalid", body: "ok" });
    assert.equal(next.center.bright, START.center.bright);
    assert.equal(next.spread.bright, START.spread.bright);
    assert.notEqual(next.center.body, START.center.body);
  });

  it("computes symmetric distance and bounded processGap", () => {
    const S = familyMatrix(
      [
        { id: "a", angle: 0, tier: 1 },
        { id: "b", angle: 60, tier: 1 }
      ],
      { spread: 120, sameTier: 0.4 }
    );
    const c1 = { bright: 2, body: 3, unusual: 0, sweet: 3, flavour: { a: 1 }, process: { washed: 1 } };
    const c2 = { bright: 4, body: 2, unusual: 1, sweet: 4, flavour: { b: 1 }, process: { natural: 1 } };
    assert.equal(distance(c1, c2, S), distance(c2, c1, S));
    assert.equal(processGap({ washed: 1 }, { natural: 1 }), 1);
  });
});

describe("src/scripts/choose.js", () => {
  it("evaluates methodFit, meets, rank, and layout overflow guard", () => {
    const coffee = {
      slug: "a",
      out: false,
      omni: true,
      roasts: ["Фильтр"],
      grind: ["В зернах", "Фильтр"],
      use: ["Молочные напитки"],
      coded: { acidity: 2, density: 4, ferment: 0, sweetness: 3 },
      position: { bright: 2, body: 4, unusual: 0 }
    };
    const fitRes = methodFit(coffee, { roast: "Эспрессо", grind: "Эспрессо" });
    assert.equal(fitRes.ok, true);
    assert.equal(fitRes.grind, "В зернах");
    assert.equal(meets(coffee, { use: "Молочные напитки", acidity: { max: 2.5 } }), true);
    assert.throws(() => meets(coffee, { bogus: 1 }), /unknown condition/);

    const ranked = rank([coffee], [{ test: () => false, miss: () => "miss", near: () => 0.5 }]);
    assert.equal(ranked.empty, true);
    assert.equal(ranked.near.length, 1);

    const pts = [
      { id: "a", x: 1, y: 2 },
      { id: "b", x: 4, y: 5 }
    ];
    const placed = layout(pts, { x0: 0, x1: 5, y0: 1, y1: 6, aspect: 1.1, r: 0.05 });
    assert.ok(clearance(placed, { aspect: 1.1, r: 0.05 }) >= 1);
    assert.throws(
      () => layout(Array.from({ length: 10 }, (_, i) => ({ id: String(i), x: 1, y: 2 })), { x0: 0, x1: 5, y0: 1, y1: 6, r: 0.4 }),
      /exceed/
    );
  });
});

describe("src/scripts/quiz.js & feedback.js", () => {
  it("handles empty eligible pool gracefully in quiz.result()", () => {
    const quizData = readJson("src/data/quiz.json");
    const empty = quizResult({ method: "pourover", milk: "no", now: "none", taste: "bright" }, { ...quizData, coffees: [] });
    assert.deepEqual(empty.picks, []);
  });

  it("handles missing delivered date in askState() and escapes replyHtml()", () => {
    const fbData = readJson("src/data/feedback.json");
    assert.deepEqual(askState({ status: "delivered", delivered: null, items: [] }, "2026-08-20", fbData), {
      ask: false,
      wait: null
    });
    assert.equal(weightOf({ issue: "grind", slug: "x" }, fbData).w, 0);

    const html = replyHtml(
      {
        said: '<script>alert(1)</script>',
        lines: ['Line <b>bold</b>'],
        next: { slug: 'a"b', name: "Кофе <X>", label: "Ярче", line: "Попробуйте" }
      },
      'bad"slug',
      fbData,
      '../"bad/'
    );
    assert.ok(!html.includes("<script>"));
    assert.ok(!html.includes('href="../"bad/'));
    assert.ok(html.includes("&lt;script&gt;"));
  });
});

describe("src/scripts/roast-schedule.js", () => {
  it("rolls weekend orders over to Monday and uses 'во Вт' for Tuesday delivery", () => {
    const cfg = { days: [1, 2, 3, 4, 5], hour: 10, tz: 3 };
    // Friday 2026-10-09 at 12:00 UTC (after 10:00 roast) -> next roast Monday 2026-10-12 10:00, ship Tuesday 2026-10-13
    const state = formatRoastState({ ...cfg, from: new Date("2026-10-09T12:00:00Z") });
    assert.equal(state.at.toISOString(), "2026-10-12T10:00:00.000Z");
    assert.equal(state.far, true);
    assert.ok(state.shipText.includes("во\u00a0Вт"), `Expected "во Вт", got: ${state.shipText}`);

    const sameDay = nextRoast({ ...cfg, from: new Date("2026-10-12T08:00:00Z") });
    assert.equal(sameDay.at.toISOString(), "2026-10-12T10:00:00.000Z");
  });
});

describe("src/scripts/shop-state.js", () => {
  const catalog = new Map([
    [
      "keniya",
      {
        slug: "keniya",
        out: false,
        weights: [
          ["200 г", 1180],
          ["1 кг", 4400]
        ],
        grind: ["В зернах", "Фильтр"],
        roasts: [["Фильтр", "Фильтр"]]
      }
    ],
    [
      "soldout",
      {
        slug: "soldout",
        out: true,
        weights: [["200 г", 700]],
        grind: ["В зернах"],
        roasts: [["Эспрессо", "Эспрессо"]]
      }
    ]
  ]);

  it("merges duplicate bag items and clamps quantities at 99", () => {
    let bag = addBagItem([], { slug: "keniya", weight: "200 г", qty: 60, price: 1180 });
    bag = addBagItem(bag, { slug: "keniya", weight: "200 г", qty: 50, price: 1180 });
    assert.equal(bag.length, 1);
    assert.equal(bag[0].qty, 99);
  });

  it("normalizes unknown slugs and calculates cart summary safely", () => {
    const lines = normalizeBag(
      [
        { slug: "missing", qty: 2 },
        { slug: "keniya", weight: "invalid", qty: 2 },
        { slug: "keniya", weight: "200 г", grind: "В зернах", roast: "Фильтр", qty: 1 },
        { slug: "soldout", weight: "200 г", qty: 1 }
      ],
      catalog
    );
    assert.equal(lines.length, 2);
    assert.equal(lines[0].qty, 3);

    const summary = summarizeCart(lines, catalog, {
      freeFrom: 1799,
      shipPrice: 415,
      useBeans: true,
      beansBalance: 500,
      earnRate: 0.05
    });
    assert.equal(summary.goods, 3540);
    assert.equal(summary.freeDelivery, true);
    assert.equal(summary.delivery, 0);
    assert.equal(summary.spentBeans, 500);
    assert.equal(summary.total, 3040);
    assert.equal(summary.hasGone, true);

    // Zero freeFrom threshold must never produce NaN%
    const zeroFree = summarizeCart(lines, catalog, {
      freeFrom: 0,
      shipPrice: 415,
      useBeans: false,
      beansBalance: 0,
      earnRate: 0
    });
    assert.equal(zeroFree.freeProgress, 100);
  });

  it("validates Russian phone numbers (requires 10 digits after +7) and emails", () => {
    assert.equal(isValidPhone("+7 999 123 45 67"), true);
    assert.equal(isValidPhone("89991234567"), true);
    assert.equal(isValidPhone("9991234567"), true);
    assert.equal(isValidPhone("+7 999 123 45 6"), false); // only 9 digits after +7
    assert.equal(isValidPhone("12345"), false);
    assert.equal(isValidEmail("tim@qqcoffee.ru"), true);
    assert.equal(isValidEmail("not-an-email"), false);
  });
});
