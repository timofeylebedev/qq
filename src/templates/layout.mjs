// Base page shell: <head>, navbar, mobile tabbar, footer, section headings, and arrow controls.
import { existsSync } from "node:fs";
import { esc, icon, href, cls } from "./util.mjs";

const navItem = (ctx, [t, to]) => `<a${to ? ` href="${href(ctx, to)}"${ctx.here === to ? ' aria-current="page"' : ""}` : ""}>${esc(t)}</a>`;

export function page(ctx, { title, description, body, ground = "paper", main = "" }) {
  const { nav, footer: f } = ctx.site;
  const full = nav.groups.flat().map((x) => `<li>${navItem(ctx, x)}</li>`).join("");
  const tools = nav.tools.map(([l, to, ic]) =>
    `<a class="nav__tool${ic === "search" ? "" : " nav__tool--tab"}"${to ? ` href="${href(ctx, to)}"${ctx.here === to ? ' aria-current="page"' : ""}` : ""}${ic === "bag" ? " data-bag" : ""}>${icon(ic)}<span class="sr">${esc(l)}</span>${ic === "bag" ? '<span class="nav__count" data-bag-count hidden></span>' : ""}</a>`).join("");
  const tabs = nav.tabs.map(([t, to, ic]) =>
    `<li><a class="tabbar__item"${to ? ` href="${href(ctx, to)}"${ctx.here === to ? ' aria-current="page"' : ""}` : ic === "bag" ? " data-bag" : ""}>${icon(ic)}<span>${esc(t)}</span>${ic === "bag" ? '<span class="nav__count" data-bag-count hidden></span>' : ""}</a></li>`).join("");
  const social = f.social.filter(([, ic]) => existsSync(new URL(`../assets/icons/${ic}.svg`, import.meta.url))).map(([name, ic, to]) => `<li>${to
    ? `<a class="footer__soc" data-net="${ic}" href="${esc(to)}" target="_blank" rel="noopener" aria-label="${esc(name)}" title="${esc(name)}">${icon(ic)}</a>`
    : `<span class="footer__soc" data-net="${ic}" role="img" aria-label="${esc(name)}" title="${esc(name)}">${icon(ic)}</span>`}</li>`).join("");
  const groups = f.groups.map(([t, ls]) => `<div class="footer__group"><h2 class="footer__title">${esc(t)}</h2><ul>${ls.map(([x, to]) => `<li><a href="${href(ctx, to)}">${esc(x)}</a></li>`).join("")}</ul></div>`).join("");
  const boot = ctx.page === "home" || ctx.page === "business"
    ? `\n<script>matchMedia("(prefers-reduced-motion: reduce)").matches||document.documentElement.setAttribute("data-intro","")</script>`
    : ctx.page === "catalog"
      ? `\n<script>matchMedia("(prefers-reduced-motion: reduce)").matches||performance.getEntriesByType("navigation")[0]?.type==="back_forward"||document.documentElement.setAttribute("data-enter","")</script>` : "";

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
<script vite-ignore src="${ctx.rel || ""}vt.js"></script>${boot}
<script type="module" src="/scripts/main.js"></script>
</head>
<body>
<div class="page" data-page>
<a class="skip" href="#main">К содержанию</a>
<div class="bar-guard" aria-hidden="true"></div>
<header class="nav" data-nav data-ground="${ground}">
  <div class="nav__bar"><div class="nav__in">
    ${ctx.page === "home" ? `<button class="nav__logo" type="button" aria-label="QQ Coffee, к началу страницы" data-to-top>${icon("logo")}</button>` : `<a class="nav__logo" href="${ctx.rel || "./"}" aria-label="QQ Coffee, на главную">${icon("logo")}</a>`}
    <nav class="nav__links nav__links--full" aria-label="Разделы"><ul>${full}</ul></nav>
    <nav class="nav__links nav__links--short" aria-label="Разделы"><ul>${nav.short.map((x) => `<li>${navItem(ctx, x)}</li>`).join("")}</ul></nav>
    <div class="nav__tools">${tools}<button class="nav__tool nav__burger" type="button" aria-expanded="false" aria-controls="menu" aria-label="Меню" data-menu-button>${icon("menu")}</button></div>
  </div></div>
  <div class="menu" id="menu" data-menu><nav aria-label="Меню"><ul>${full}</ul></nav></div>
</header>
<nav class="tabbar" data-tabbar data-ground="paper" aria-label="Покупки"><ul>${tabs}</ul></nav>
<main id="main"${main ? ` class="${main}"` : ""}>
${body}
</main>
<footer class="footer" data-ground="cloud">
 <div class="col"><div class="footer__inner">
  <div class="footer__brand">
    <picture class="footer__mark"><source media="(prefers-reduced-motion: reduce)" srcset="/assets/img/logo-flame-still.svg"><img src="/assets/img/logo-flame.svg" alt="QQ Coffee" width="218" height="332" loading="lazy" decoding="async"></picture>
    <div class="footer__legal"><p>${esc(f.copyright)}</p><a href="${href(ctx, f.privacy[1])}">${esc(f.privacy[0])}</a></div>
  </div>
  <div class="footer__links">
    <form class="footer__news" data-newsletter>
      <label class="footer__label" for="news-email">${esc(f.newsletter)}</label>
      <div class="field"><input id="news-email" type="email" name="email" placeholder="Ваш Email" autocomplete="email" required><button type="submit" aria-label="Подписаться">${icon("arrow-right")}</button></div>
    </form>
    <section class="footer__follow" aria-labelledby="footer-social"><h2 class="footer__label" id="footer-social">Мы в соцсетях</h2><ul class="footer__social" aria-labelledby="footer-social">${social}</ul></section>
    ${groups}
  </div>
 </div></div>
</footer>
<div class="toast" role="status" aria-live="polite" data-toast></div>
</div>
</body>
</html>
`;
}

export const head = ({ title, id, level = 2, aside = "", center = false, lead = "", middle = "", typeset = "" }) =>
  `<div class="${cls("head", center && "head--center", middle && "head--middle")}"><h${level} class="head__title"${id ? ` id="${id}"` : ""}${typeset ? ` data-typeset="${typeset}"` : ""}>${esc(title)}</h${level}>${lead ? `<p class="head__lead">${esc(lead)}</p>` : ""}${middle ? `<div class="head__middle">${middle}</div>` : ""}${aside ? `<div class="head__aside">${aside}</div>` : ""}</div>`;

export const arrows = (label, target) =>
  `<div class="arrows" role="group" aria-label="${esc(label)}"><button class="arrows__btn" type="button" data-prev="${target}" aria-label="Назад">${icon("arrow-left")}</button><button class="arrows__btn" type="button" data-next="${target}" aria-label="Вперёд">${icon("arrow-right")}</button></div>`;
