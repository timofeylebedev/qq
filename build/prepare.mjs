// Single-process data & token preparation pipeline (replaces 7 sequential Node cold-starts).
import { isMain, readJson, readText, writeJsonIfChanged } from "./lib.mjs";
import { parseCsv, build as buildProducts } from "./data.mjs";
import { model as buildTaste } from "./taste.mjs";
import { build as buildPeople } from "./people.mjs";
import { build as buildChoose } from "./choose.mjs";
import { build as buildQuiz } from "./quiz.mjs";
import { build as buildFeedback } from "./feedback.mjs";
import { generate as generateTokens } from "./tokens.mjs";

/**
 * Run the full or partial data + token build in memory, writing outputs only when changed.
 * @param {{ quiet?: boolean, tokens?: boolean, data?: boolean }} [options]
 */
export function prepare({ quiet = false, tokens = true, data = true } = {}) {
  const summary = {};

  if (data) {
    const rows = parseCsv(readText("data/products.csv"));
    const prices = readJson("data/prices.json");
    const flavours = readJson("data/flavours.json");
    const site = readJson("data/site.json");

    const productsPayload = buildProducts({ rows, prices });
    writeJsonIfChanged("src/data/products.json", productsPayload);

    const tastePayload = buildTaste({
      rows,
      products: productsPayload.products,
      flavours,
      site
    });
    writeJsonIfChanged("src/data/taste.json", tastePayload);
    if (tastePayload.unmapped.length && !quiet) {
      console.warn(`build/taste.mjs: unmapped descriptors: ${tastePayload.unmapped.join(", ")}`);
    }

    const peoplePayload = buildPeople({
      taste: tastePayload,
      products: productsPayload.products,
      source: readJson("data/people.json")
    });
    writeJsonIfChanged("src/data/people.json", peoplePayload);

    const choosePayload = buildChoose({
      config: readJson("data/choose.json"),
      products: productsPayload.products,
      taste: tastePayload,
      site,
      flavours
    });
    writeJsonIfChanged("src/data/choose.json", choosePayload);

    const { data: quizPayload, checked: quizChecked } = buildQuiz({
      config: readJson("data/quiz.json"),
      choose: choosePayload,
      taste: tastePayload,
      products: productsPayload.products,
      flavours,
      site
    });
    writeJsonIfChanged("src/data/quiz.json", quizPayload, 0);

    const { data: feedbackPayload, checked: feedbackChecked } = buildFeedback({
      config: readJson("data/feedback.json"),
      quiz: quizPayload,
      choose: choosePayload,
      taste: tastePayload,
      products: productsPayload.products,
      site
    });
    writeJsonIfChanged("src/data/feedback.json", feedbackPayload, 0);

    summary.coffees = productsPayload.products.length;
    summary.reviews = peoplePayload.coffees.reduce((sum, c) => sum + c.count, 0);
    summary.quizChecked = quizChecked;
    summary.feedbackChecked = feedbackChecked;
  }

  if (tokens) {
    summary.tokens = generateTokens();
  }

  if (!quiet) {
    const bits = [];
    if (data) {
      bits.push(
        `${summary.coffees} coffees`,
        `${summary.reviews} reviews`,
        `${summary.quizChecked} quiz sets`,
        `${summary.feedbackChecked} feedback cases`
      );
    }
    if (tokens) {
      bits.push(`${summary.tokens.roles} sizes`, `${summary.tokens.colors} colours`);
    }
    console.log(`prepare: ${bits.join(", ")}`);
  }

  return summary;
}

if (isMain(import.meta.url)) {
  const args = new Set(process.argv.slice(2));
  const tokensOnly = args.has("--tokens");
  const dataOnly = args.has("--data");
  prepare({
    quiet: args.has("--quiet"),
    tokens: !dataOnly,
    data: !tokensOnly
  });
}
