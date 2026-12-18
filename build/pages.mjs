// Generate static HTML pages from src/templates/ and data/ into src/ for Vite.
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fromRoot, isMain, PAGE_DIRS, writeTextIfChanged } from "./lib.mjs";
import { read } from "../src/templates/util.mjs";
import * as home from "../src/templates/home.mjs";
import * as catalog from "../src/templates/catalog.mjs";
import * as product from "../src/templates/product.mjs";
import * as info from "../src/templates/info.mjs";
import * as shop from "../src/templates/shop.mjs";
import * as account from "../src/templates/account.mjs";

const SRC_DIR = fromRoot("src");

const STATIC_PAGES = [
  ["business/", info.business, "business/"],
  ["faq/", info.faq],
  ["delivery/", info.delivery],
  ["contacts/", info.contactsPage, "contacts/"],
  ["privacy/", info.privacy],
  ["about/", info.about],
  ["cart/", shop.cart, "cart/"],
  ["favourites/", shop.favourites, "favourites/"],
  ["checkout/", shop.checkoutSignIn],
  ["checkout/details/", shop.checkoutDetails],
  ["checkout/delivery/", shop.checkoutDelivery],
  ["account/", account.profile, "account/"],
  ["account/beans/", (ctx) => account.profile(ctx, { beans: true }), "account/"],
  ["account/orders/", account.orders, "account/"],
  ["account/purchases/", account.purchases, "account/"],
  ["account/settings/", account.settings, "account/"]
];

export const DIRS = PAGE_DIRS;

/** Remove generated HTML files that are no longer part of the current page set. */
function pruneOrphans(dirPath, keepSet) {
  if (!existsSync(dirPath)) return;
  for (const name of readdirSync(dirPath)) {
    const full = join(dirPath, name);
    if (statSync(full).isDirectory()) {
      pruneOrphans(full, keepSet);
      if (readdirSync(full).length === 0) rmSync(full, { recursive: true });
    } else {
      const rel = relative(SRC_DIR, full).split(sep).join("/");
      if (rel.endsWith(".html") && !keepSet.has(rel)) rmSync(full);
    }
  }
}

/** Render every site page into src/ (writing only changed files and pruning stale HTML). */
export function pages() {
  const base = {
    site: read("data/site.json"),
    products: read("src/data/products.json").products,
    company: read("data/company.json")
  };
  const relPrefix = (path) => "../".repeat(path.split("/").filter(Boolean).length);

  const rendered = [
    ["index.html", home.render({ ...base, page: "home", rel: "" })],
    ["catalog/index.html", catalog.render({ ...base, page: "catalog", here: "catalog/", rel: "../" })],
    ...base.products.map((item) => [
      `coffee/${item.slug}/index.html`,
      product.render({ ...base, page: "product", rel: "../../" }, item)
    ]),
    ...STATIC_PAGES.map(([path, renderFn, here]) => [
      path + "index.html",
      renderFn({
        ...base,
        page: path.replace(/\/$/, "").replace(/\//g, "-"),
        here,
        rel: relPrefix(path)
      })
    ]),
    ...account.orderIds(base.products).map((id) => [
      `account/orders/${id}/index.html`,
      account.order({ ...base, page: "order", here: "account/", rel: "../../../" }, id)
    ])
  ];

  const expected = new Set(rendered.map(([relPath]) => relPath));
  for (const [relPath, html] of rendered) {
    writeTextIfChanged(resolve(SRC_DIR, relPath), html);
  }
  for (const dir of DIRS) {
    pruneOrphans(resolve(SRC_DIR, dir), expected);
  }

  return rendered.map(([relPath]) => relPath);
}

if (isMain(import.meta.url)) {
  console.log(`pages: ${pages().length} written`);
}
