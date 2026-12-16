// The frame of every page: <head>, the navbar, the footer, and the one stylesheet and script of the site.
// Everything of the page is in one box, <div class="page" data-page>: in Safari on a Mac the page scrolls in it, so
// Safari's top bar stays solid (site-kit/runtime/box.js, inlined first in <head> by build/plugins.js inlineScripts;
// ?qqbox=1 / ?qqbox=0 turn it on or off in any browser; scripts/scroller.js). Elsewhere it is an ordinary block. The
// bar guard keeps Safari's bottom bar on iPhone plain glass (site-kit/runtime/safari.css).
import { existsSync } from "node:fs";
import { esc, icon, href, cls } from "./util.mjs";

export function page(ctx, { title, description, body, ground = "paper", main = "" }) {
  const { site } = ctx;
  return `<!doctype html>
<html lang="ru" data-root="${ctx.rel || "./"}" data-over="${ground}" data-box-param="qqbox">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<script data-inline src="site-kit/runtime/box.js"></script>
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/assets/icons/mark.svg" type="image/svg+xml">
<link rel="stylesheet" href="/styles/main.css">
<link rel="expect" href="${ctx.page === "product" ? "#product-title" : "#contacts"}" blocking="render">
<script vite-ignore src="${ctx.rel || ""}vt.js"></script>${ctx.page === "home" || ctx.page === "business" ? `
<script>matchMedia("(prefers-reduced-motion: reduce)").matches||document.documentElement.setAttribute("data-intro","")</script>` : ctx.page === "catalog" ? `
<script>matchMedia("(prefers-reduced-motion: reduce)").matches||performance.getEntriesByType("navigation")[0]?.type==="back_forward"||document.documentElement.setAttribute("data-enter","")</script>` : ""}
<script type="module" src="/scripts/main.js"></script>
</head>
<body>
<div class="page" data-page>
<a class="skip" href="#main">К содержанию</a>
<div class="bar-guard" aria-hidden="true"></div>
${navbar(ctx, ground)}
<main id="main"${main ? ` class="${main}"` : ""}>
${body}
</main>
${footer(ctx)}
<div class="toast" role="status" aria-live="polite" data-toast></div>
</div>
</body>
</html>
`;
}

// The navbar: the logo, the sections, the tools (search, favourites, bag, profile), in four steps (media.css):
//   wide        every section in one row («Кофе, Каскара, Дрипы, Сеты, Бизнесу, Журнал, Контакты»; «Бизнесу» in place of «Кофейням» and «Офисам», Tim, 10 Dec)
//   --links     four short sections («Каталог, Бизнесу, Журнал, Контакты»)
//   below       the burger: the menu, every section in cells (two columns from the tab bar's step up), sliding in
//               from under the bar
//   --phone     the bag, favourites and profile leave the bar for the tab bar at the foot of the screen
// An item links only to a page that exists (data/site.json nav): the others are labels without a link (<a> without
// href) until their page is made. On the home page the logo is not a link (it would only reload the page, Tim, round 6):
// it is a button that takes the page back to its top, with no hover ground. The navbar takes the colour of the section under it (data-ground, scripts/nav.js).
const navItem = (ctx, [t, to], c = "") => to
  ? `<a${c ? ` class="${c}"` : ""} href="${href(ctx, to)}"${ctx.here === to ? ' aria-current="page"' : ""}>${esc(t)}</a>`
  : `<a${c ? ` class="${c}"` : ""}>${esc(t)}</a>`;

function navbar(ctx, ground) {
  const { groups, short, tabs } = ctx.site.nav;
  const full = groups.flat().map((x) => `<li>${navItem(ctx, x)}</li>`).join("");   // one row (Tim, round 5); the groups stay in the data for the menu
  // the tools (search, favourites, bag, profile): an icon each, linked when its page exists; the bag shows its count
  const tool = ([label, to, ic]) => {
    const cls = "nav__tool" + (ic === "search" ? "" : " nav__tool--tab");
    const extra = (to ? ` href="${href(ctx, to)}"` : "") + (to && ctx.here === to ? ' aria-current="page"' : "") + (ic === "bag" ? " data-bag" : "");
    return `<a class="${cls}"${extra}>${icon(ic)}<span class="sr">${esc(label)}</span>${ic === "bag" ? '<span class="nav__count" data-bag-count hidden></span>' : ""}</a>`;
  };
  return `<header class="nav" data-nav data-ground="${ground}">
  <div class="nav__bar"><div class="nav__in">
    ${ctx.page === "home"
      ? `<button class="nav__logo" type="button" aria-label="QQ Coffee, к началу страницы" data-to-top>${icon("logo")}</button>`
      : `<a class="nav__logo" href="${ctx.rel || "./"}" aria-label="QQ Coffee, на главную">${icon("logo")}</a>`}
    <nav class="nav__links nav__links--full" aria-label="Разделы"><ul>${full}</ul></nav>
    <nav class="nav__links nav__links--short" aria-label="Разделы"><ul>${short.map((x) => `<li>${navItem(ctx, x)}</li>`).join("")}</ul></nav>
    <div class="nav__tools">
      ${ctx.site.nav.tools.map(tool).join("\n      ")}
      <button class="nav__tool nav__burger" type="button" aria-expanded="false" aria-controls="menu" aria-label="Меню" data-menu-button>${icon("menu")}</button>
    </div>
  </div></div>
  <div class="menu" id="menu" data-menu>
    <nav aria-label="Меню"><ul>${groups.flat().map((x) => `<li>${navItem(ctx, x)}</li>`).join("")}</ul></nav>
  </div>
</header>
<nav class="tabbar" data-tabbar data-ground="paper" aria-label="Покупки"><ul>${tabs.map(([t, to, ic]) => `<li>${to
    ? `<a class="tabbar__item" href="${href(ctx, to)}"${ctx.here === to ? ' aria-current="page"' : ""}>`
    : `<a class="tabbar__item"${ic === "bag" ? " data-bag" : ""}>`}${icon(ic)}<span>${esc(t)}</span>${ic === "bag" ? '<span class="nav__count" data-bag-count hidden></span>' : ""}</a></li>`).join("")}</ul></nav>`;
}

// The footer: the animated flame (the logo from Tim, round 3) with QQ's social pages in its cell's top left corner
// (marketing's row 6: filled icons in a see-through ink) and the copyright at its foot on the left, the newsletter and
// four groups of links on the right. A social page without an address yet is the icon alone (no link).
// A page whose mark is not in src/assets/icons yet (Дзен, until its official file) is left out. The marks are
// lavender-ink (Tim, 10 Dec). From L the two halves are squares. The flame is a file (SMIL, about 27 KB gzipped,
// loaded lazily); with «reduce motion» its first frame stands still.
function footer(ctx) {
  const f = ctx.site.footer;
  const groups = f.groups.map(([title, links]) => `<div class="footer__group">
      <h2 class="footer__title">${esc(title)}</h2>
      <ul>${links.map(([t, to]) => `<li><a href="${href(ctx, to)}">${esc(t)}</a></li>`).join("")}</ul>
    </div>`).join("\n    ");
  return `<footer class="footer" data-ground="cloud">
 <div class="col"><div class="footer__inner">
  <div class="footer__brand">
    <picture class="footer__mark"><source media="(prefers-reduced-motion: reduce)" srcset="/assets/img/logo-flame-still.svg"><img src="/assets/img/logo-flame.svg" alt="QQ Coffee" width="218" height="332" loading="lazy" decoding="async"></picture>
    <div class="footer__legal">
      <p>${esc(f.copyright)}</p>
      <a href="${href(ctx, f.privacy[1])}">${esc(f.privacy[0])}</a>
    </div>
  </div>
  <div class="footer__links">
    <form class="footer__news" data-newsletter>
      <label class="footer__label" for="news-email">${esc(f.newsletter)}</label>
      <div class="field">
        <input id="news-email" type="email" name="email" placeholder="Ваш Email" autocomplete="email" required>
        <button type="submit" aria-label="Подписаться">${icon("arrow-right")}</button>
      </div>
    </form>
    <section class="footer__follow" aria-labelledby="footer-social">
      <h2 class="footer__label" id="footer-social">Мы в соцсетях</h2>
      <ul class="footer__social" aria-labelledby="footer-social">${f.social.filter(([, ic]) => existsSync(new URL(`../assets/icons/${ic}.svg`, import.meta.url))).map(([name, ic, to]) => `<li>${to
      ? `<a class="footer__soc" data-net="${ic}" href="${esc(to)}" target="_blank" rel="noopener" aria-label="${esc(name)}" title="${esc(name)}">${icon(ic)}</a>`
      : `<span class="footer__soc" data-net="${ic}" role="img" aria-label="${esc(name)}" title="${esc(name)}">${icon(ic)}</span>`}</li>`).join("")}</ul>
    </section>
    ${groups}
  </div>
 </div></div>
</footer>`;
}

// A section heading with its controls on the right (arrows, a counter); the same on every page.
// `middle` stands in the middle of the head (the pager of new arrivals): from M between the title and the aside,
// below M on its own row under them. `typeset` is the title's data-typeset (site-kit's typesetter), for a title whose
// held piece would be wider than the column.
export function head({ title, id, level = 2, aside = "", center = false, lead = "", middle = "", typeset = "" }) {
  return `<div class="${cls("head", center && "head--center", middle && "head--middle")}">
    <h${level} class="head__title"${id ? ` id="${id}"` : ""}${typeset ? ` data-typeset="${typeset}"` : ""}>${esc(title)}</h${level}>${lead ? `\n    <p class="head__lead">${esc(lead)}</p>` : ""}${middle ? `\n    <div class="head__middle">${middle}</div>` : ""}${aside ? `\n    <div class="head__aside">${aside}</div>` : ""}
  </div>`;
}

// Prev / next arrows: two square cells divided by a hairline (Figma «Product details block»)
export const arrows = (label, target) => `<div class="arrows" role="group" aria-label="${esc(label)}">
      <button class="arrows__btn" type="button" data-prev="${target}" aria-label="Назад">${icon("arrow-left")}</button>
      <button class="arrows__btn" type="button" data-next="${target}" aria-label="Вперёд">${icon("arrow-right")}</button>
    </div>`;
