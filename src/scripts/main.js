// The script of every page: each part starts only if its markup is on the page. The catalog filters, the product
// stage and the other big parts load on demand (their own files).
import "./focus.js";   // focus rings for the keyboard only
import { initScroll, initResizeKeep } from "./scroll.js";
import { initNav } from "./nav.js";
import { initToggles } from "./toggle.js";
import { initRoast } from "./roast.js";
import { initBuy } from "./buy.js";
import { initSliders } from "./slider.js";
import { initFacts } from "./facts.js";
import { initCart } from "./cart.js";
import { initFavs } from "./favs.js";
import { initUi } from "./ui.js";
import { initCheckout } from "./checkout.js";
import { initMenus } from "./menus.js";
import { stylesReady } from "site-kit/runtime/styles.js";

// Safari may run this module before the stylesheets have applied (WebKit bug 261655): nothing is started or measured
// before they have (site-kit/runtime/styles.js)
await stylesReady();

initScroll();
initResizeKeep();
initNav();
initToggles();
initRoast();
initBuy();
initSliders();
initFacts();
initCart();
initFavs();
initUi();
initCheckout();
initMenus();

if (document.documentElement.hasAttribute("data-intro")) import("./hero.js").then((m) => m.initHero());
if (document.querySelector("[data-hero-video]")) import("./video.js").then((m) => m.initVideo());
if (document.querySelector("[data-offers]")) import("./offers.js").then((m) => m.initOffers());
if (document.querySelector("[data-curl]")) import("./curl.js").then((m) => m.initCurl());
if (document.querySelector("[data-wall]")) import("./wall.js").then((m) => m.initWall());
if (document.querySelector("[data-stage]")) import("./product.js").then((m) => m.initStage());
if (document.querySelector("[data-people]")) import("./people.js").then((m) => m.initPeople());
if (document.querySelector("[data-filters]")) import("./filters.js").then((m) => m.initFilters());
// the quiz (its dialog on the catalogue) writes its result cards; what it saved shows on
// the catalogue, a coffee's page and the profile (scripts/tastesaved.js)
if (document.querySelector("[data-quiz]")) import("./quizpage.js").then((m) => m.initQuiz());
if (document.querySelector("[data-fit], [data-taste-part], [data-people], [data-mine]")) import("./tastesaved.js").then((m) => m.initSaved());
if (document.querySelector("[data-fb-account]")) import("./feedbackpage.js").then((m) => m.initFeedback());
