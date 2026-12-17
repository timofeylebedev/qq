// Generate static HTML pages from src/templates/ and data/ into src/ for Vite.
import { writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { read } from "../src/templates/util.mjs";
import * as home from "../src/templates/home.mjs";
import * as catalog from "../src/templates/catalog.mjs";
import * as product from "../src/templates/product.mjs";
import * as info from "../src/templates/info.mjs";
import * as shop from "../src/templates/shop.mjs";
import * as acc from "../src/templates/account.mjs";

const src = resolve(import.meta.dirname, "../src");
const PAGES = [
  ["business/", info.business, "business/"], ["faq/", info.faq], ["delivery/", info.delivery], ["contacts/", info.contactsPage, "contacts/"],
  ["privacy/", info.privacy], ["about/", info.about], ["cart/", shop.cart, "cart/"], ["favourites/", shop.favourites, "favourites/"],
  ["checkout/", shop.checkoutSignIn], ["checkout/details/", shop.checkoutDetails], ["checkout/delivery/", shop.checkoutDelivery],
  ["account/", acc.profile, "account/"], ["account/beans/", (ctx) => acc.profile(ctx, { beans: true }), "account/"],
  ["account/orders/", acc.orders, "account/"], ["account/purchases/", acc.purchases, "account/"], ["account/settings/", acc.settings, "account/"]
];
export const DIRS = ["coffee", ...new Set(PAGES.map(([p]) => p.split("/")[0]))];

export function pages() {
  const base = { site: read("data/site.json"), products: read("src/data/products.json").products, company: read("data/company.json") };
  const rel = (p) => "../".repeat(p.split("/").filter(Boolean).length);
  const out = [
    ["index.html", home.render({ ...base, page: "home", rel: "" })],
    ["catalog/index.html", catalog.render({ ...base, page: "catalog", here: "catalog/", rel: "../" })],
    ...base.products.map((p) => [`coffee/${p.slug}/index.html`, product.render({ ...base, page: "product", rel: "../../" }, p)]),
    ...PAGES.map(([p, fn, here]) => [p + "index.html", fn({ ...base, page: p.replace(/\/$/, "").replace(/\//g, "-"), here, rel: rel(p) })]),
    ...acc.orderIds(base.products).map((id) => [`account/orders/${id}/index.html`, acc.order({ ...base, page: "order", here: "account/", rel: "../../../" }, id)])
  ];
  for (const d of DIRS) if (existsSync(resolve(src, d))) rmSync(resolve(src, d), { recursive: true });
  for (const [p, html] of out) { mkdirSync(dirname(resolve(src, p)), { recursive: true }); writeFileSync(resolve(src, p), html); }
  return out.map(([p]) => p);
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(`pages: ${pages().length} written`);
