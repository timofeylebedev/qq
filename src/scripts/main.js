// Page entry script: waits for stylesheets, starts shared behaviours, lazy-loads heavy page modules.
import { stylesReady } from "site-kit/runtime/styles.js";
import { initScroll } from "./scroll.js";
import { initNav } from "./nav.js";
import { initRoast } from "./roast.js";
import { initShop } from "./shop.js";
import { initSliders } from "./slider.js";
import { initFacts } from "./facts.js";
import { initUi } from "./ui.js";

await stylesReady();
initScroll(); initNav(); initRoast(); initShop(); initSliders(); initFacts(); initUi();

if (document.documentElement.hasAttribute("data-intro")) import("./hero.js").then((m) => m.initHero());
if (document.querySelector("[data-offers]")) import("./offers.js").then((m) => m.initOffers());
if (document.querySelector("[data-curl]")) import("./curl.js").then((m) => m.initCurl());
if (document.querySelector("[data-filters]")) import("./filters.js").then((m) => m.initFilters());
if (document.querySelector("[data-quiz]")) import("./quizpage.js").then((m) => m.initQuiz());
if (document.querySelector("[data-fit], [data-taste-part], [data-people], [data-mine]")) import("./tastesaved.js").then((m) => m.initSaved());
if (document.querySelector("[data-fb-account]")) import("./feedbackpage.js").then((m) => m.initFeedback());
