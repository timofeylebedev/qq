// Page entry script: waits for stylesheets, initializes core behaviours, and lazy-loads page-specific modules.
import { stylesReady } from "site-kit/runtime/styles.js";
import { initScroll } from "./scroll.js";
import { initNav } from "./nav.js";
import { initShop } from "./shop.js";
import { initUi } from "./ui.js";

await stylesReady();

initScroll();
initNav();
initShop();
initUi();

const boot = (condition, loader) => {
  if (condition) loader();
};

boot(document.documentElement.hasAttribute("data-intro"), () => import("./hero.js").then((m) => m.initHero()));
boot(document.querySelector("[data-roast]"), () => import("./roast.js").then((m) => m.initRoast()));
boot(document.querySelector("[data-facts-modal]"), () => import("./facts.js").then((m) => m.initFacts()));
boot(document.querySelector("[data-offers]"), () => import("./offers.js").then((m) => m.initOffers()));
boot(document.querySelector("[data-curl]"), () => import("./curl.js").then((m) => m.initCurl()));
boot(document.querySelector("[data-slider], .featured__text"), () => import("./slider.js").then((m) => m.initSliders()));
boot(document.querySelector("[data-wall]"), () => import("./wall.js").then((m) => m.initWall()));
boot(document.querySelector("[data-hero-video]"), () => import("./video.js").then((m) => m.initHeroVideo()));
boot(document.querySelector("[data-cart-list]"), () => import("./cart.js").then((m) => m.initCart()));
boot(document.querySelector("[data-fav-grid]"), () => import("./favourites.js").then((m) => m.initFavs()));
boot(document.querySelector("[data-checkout-step]"), () => import("./checkout.js").then((m) => m.initCheckout()));
const hasFilters = !!document.querySelector("[data-filters]");
const hasQuiz = !!document.querySelector("[data-quiz]");
if (hasFilters && hasQuiz) {
  import("./filters.js")
    .then((m) => m.initFilters())
    .then(() => import("./quizpage.js"))
    .then((m) => m.initQuiz());
} else {
  boot(hasFilters, () => import("./filters.js").then((m) => m.initFilters()));
  boot(hasQuiz, () => import("./quizpage.js").then((m) => m.initQuiz()));
}
boot(document.querySelector("[data-fit], [data-taste-part], [data-people]"), () =>
  import("./tastesaved.js").then((m) => m.initSaved())
);
boot(document.querySelector("[data-fb-account]"), () => import("./feedbackpage.js").then((m) => m.initFeedback()));
