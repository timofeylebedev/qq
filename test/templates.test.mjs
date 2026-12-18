// Unit & integration tests for HTML templates, escaping, perf markers, and site-kit studio srcmap contract.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

import { href } from "../src/templates/util.mjs";
import { card } from "../src/templates/components.mjs";
import { dateShort, dateTime, monthOf } from "../src/templates/account-data.mjs";
import * as home from "../src/templates/home.mjs";
import * as catalog from "../src/templates/catalog.mjs";
import * as product from "../src/templates/product.mjs";
import * as info from "../src/templates/info.mjs";
import * as shop from "../src/templates/shop.mjs";
import * as account from "../src/templates/account.mjs";
import { readJson, ROOT } from "../build/lib.mjs";

const baseCtx = () => ({
  site: readJson("data/site.json"),
  products: readJson("src/data/products.json").products,
  company: readJson("data/company.json")
});

describe("template security & helpers", () => {
  it("blocks unsafe URI schemes and escapes attribute characters in href()", () => {
    const ctx = { page: "home", rel: "" };
    assert.equal(href(ctx, "javascript:alert(1)"), "#");
    assert.equal(href(ctx, "  DATA:text/html,x"), "#");
    assert.equal(href(ctx, 'catalog/?a=1&b="2"'), "catalog/?a=1&amp;b=&quot;2&quot;");
  });

  it("escapes custom text passed into card()", () => {
    const ctx = { ...baseCtx(), page: "test", rel: "" };
    const html = card(ctx, ctx.products[0], { text: '<img src=x onerror=alert(1)>' });
    assert.ok(!html.includes("<img src=x"));
    assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  });

  it("formats account dates in UTC regardless of host timezone", () => {
    assert.equal(dateShort("2026-10-05T23:55:00Z"), "5 окт");
    assert.equal(dateTime("2026-10-05T23:55:00Z"), "5 окт, 23:55");
    assert.equal(monthOf("2026-10-05T23:55:00Z"), "Октябрь");
  });
});

describe("rendered page contracts & bug regressions", () => {
  it("emits render-blocking <link rel=\"expect\"> only on view-transition pages with matching DOM target IDs", () => {
    const base = baseCtx();
    const homeHtml = home.render({ ...base, page: "home", rel: "" });
    const catalogHtml = catalog.render({ ...base, page: "catalog", here: "catalog/", rel: "../" });
    const favsHtml = shop.favourites({ ...base, page: "favourites", here: "favourites/", rel: "../" });
    const productHtml = product.render({ ...base, page: "product", rel: "../../" }, base.products[0]);
    const businessHtml = info.business({ ...base, page: "business", here: "business/", rel: "../" });
    const aboutHtml = info.about({ ...base, page: "about", rel: "../" });

    assert.ok(homeHtml.includes('rel="expect" href="#business"') && homeHtml.includes('id="business"'));
    assert.ok(catalogHtml.includes('rel="expect" href="#catalog-end"') && catalogHtml.includes('id="catalog-end"'));
    assert.ok(favsHtml.includes('rel="expect" href="#rec-title"') && favsHtml.includes('id="rec-title"'));
    assert.ok(productHtml.includes('rel="expect" href="#product-title"') && productHtml.includes('id="product-title"'));
    assert.ok(!businessHtml.includes('rel="expect"'), "Non-transition business page must not render-block");
    assert.ok(!aboutHtml.includes('rel="expect"'), "Non-transition about page must not render-block");
  });

  it("omits data-fb-account on account/settings and uses packshots in profile myMap", () => {
    const base = baseCtx();
    const settingsHtml = account.settings({ ...base, page: "account-settings", here: "account/settings/", rel: "../../" });
    const profileHtml = account.profile({ ...base, page: "account", here: "account/", rel: "../" });

    assert.ok(!settingsHtml.includes("data-fb-account"), "Settings page should not load feedback payload");
    assert.ok(profileHtml.includes("data-fb-account"), "Profile page should include feedback payload");
    assert.ok(profileHtml.includes("mymap__tip--scene"), "Profile taste map tips should use packshots");
    assert.ok(profileHtml.includes("shot-"), "Profile taste map tips should reference shot-<slug> packshots");
  });

  it("keeps site-kit studio srcmap instrumentation working in dev child process", () => {
    const sample = execFileSync(
      process.execPath,
      [
        "--import",
        "site-kit/studio/srcmap/register.mjs",
        "-e",
        'import("./src/templates/home.mjs").then((m) => import("./src/templates/util.mjs").then((u) => { const html = m.render({ site: u.read("data/site.json"), products: u.read("src/data/products.json").products, company: u.read("data/company.json"), page: "home", rel: "" }); process.stdout.write(JSON.stringify({ hasSk: html.includes("data-sk="), hasItem: html.includes("data-sk-item=") })); }))'
      ],
      { cwd: ROOT, encoding: "utf8" }
    );
    const parsed = JSON.parse(sample.trim().split("\n").pop());
    assert.equal(parsed.hasSk, true, "Studio dev srcmap should attach data-sk");
    assert.equal(parsed.hasItem, true, "Studio dev srcmap should attach data-sk-item on mapped JSON items");
  });
});
