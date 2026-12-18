// Quiz dialog markup embedded on the catalog page.
import { dialog } from "./blocks.mjs";
import { esc, href, icon, read } from "./util.mjs";

const FAMILY_DOT = {
  cocoa: "chocolate",
  nutty: "nuts",
  caramel: "sweet",
  orchard: "orchard",
  dried: "vine",
  berry: "berry",
  citrus: "citrus",
  fermented: "vine",
  tropical: "tropical"
};

export function quizDialog(ctx) {
  const quiz = read("src/data/quiz.json");
  const totalSteps = quiz.steps.length;

  const stepsHtml = quiz.steps
    .map((step, idx) => {
      const optionsHtml = step.options
        .map((opt) => {
          const dotsHtml = opt.families
            ? `<span class="qopt__dots" aria-hidden="true">${opt.families.map((fam) => `<i style="--dot: var(--c-taste-${FAMILY_DOT[fam]})"></i>`).join("")}</span>`
            : "";
          return (
            `<label class="qopt"><input class="qopt__input" type="radio" name="${esc(step.id)}" value="${esc(opt.id)}">` +
            `<span class="qopt__name">${esc(opt.ru)}</span>` +
            `${opt.hint ? `<span class="qopt__hint">${esc(opt.hint)}</span>` : ""}` +
            `${dotsHtml}</label>`
          );
        })
        .join("");

      const density = step.options.length > 6 ? "many" : step.options.length > 3 ? "some" : "few";
      return (
        `<fieldset class="qstep" data-step="${esc(step.id)}" data-i="${idx}" hidden>` +
        `<legend class="qstep__ask" tabindex="-1"><span class="sr">Вопрос ${idx + 1} из ${totalSteps}. </span><span class="qstep__q">${esc(step.ask)}</span></legend>` +
        `${step.hint ? `<p class="qstep__hint">${esc(step.hint)}</p>` : ""}` +
        `<div class="qopts qopts--${density}">${optionsHtml}</div></fieldset>`
      );
    })
    .join("");

  const barsHtml = quiz.steps.map((step) => `<i data-bar="${esc(step.id)}"></i>`).join("");
  const payload = JSON.stringify(quiz).replace(/</g, "\\u003c");

  const body = `<div class="quizbox"><div class="quiz" data-quiz>
    <form class="quiz__form" data-quiz-form aria-label="${esc(quiz.title)}">
      <div class="quiz__top"><div class="quiz__progress" aria-hidden="true">${barsHtml}</div><div class="quiz__nav"><button class="quiz__arrow" type="button" aria-label="Назад" data-quiz-back>${icon("arrow-left")}</button><button class="quiz__arrow" type="submit" aria-label="Дальше" data-quiz-next>${icon("arrow-right")}</button></div></div>
      <div class="quiz__steps">${stepsHtml}</div>
      <p class="quiz__b2b"><a class="iconlink" href="${href(ctx, quiz.b2b.href)}">${icon("arrow-steps")}<span>${esc(quiz.b2b.text)}: ${esc(quiz.b2b.hint)}</span></a></p>
    </form>
    <section class="quiz__result" data-quiz-result hidden aria-labelledby="quiz-summary"><h3 class="sr" id="quiz-summary" tabindex="-1">Ваши ответы</h3><dl class="qres__answers" data-quiz-answers></dl><div class="qres__actions"><button class="btn btn--text" type="button" data-quiz-show>Показать в каталоге</button><button class="btn btn--text btn--line" type="button" data-quiz-again>Пройти заново</button></div></section>
    <script type="application/json" id="quiz-data">${payload}</script>
  </div></div>`;

  return dialog({ id: "quiz", title: "Подобрать кофе", extra: "dialog--quiz", body });
}
