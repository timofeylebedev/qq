// Quiz dialog markup embedded on the catalog page.
import { dialog } from "./blocks.mjs";
import { esc, icon, href, read } from "./util.mjs";

const DOTS = { cocoa: "chocolate", nutty: "nuts", caramel: "sweet", orchard: "orchard", dried: "vine", berry: "berry", citrus: "citrus", fermented: "vine", tropical: "tropical" };

export function quizDialog(ctx) {
  const D = read("src/data/quiz.json"), n = D.steps.length;
  const steps = D.steps.map((s, i) => {
    const opts = s.options.map((o) => `<label class="qopt"><input class="qopt__input" type="radio" name="${s.id}" value="${o.id}"><span class="qopt__name">${esc(o.ru)}</span>${o.hint ? `<span class="qopt__hint">${esc(o.hint)}</span>` : ""}${o.families ? `<span class="qopt__dots" aria-hidden="true">${o.families.map((f) => `<i style="--dot: var(--c-taste-${DOTS[f]})"></i>`).join("")}</span>` : ""}</label>`).join("");
    return `<fieldset class="qstep" data-step="${s.id}" data-i="${i}" hidden><legend class="qstep__ask" tabindex="-1"><span class="sr">Вопрос ${i + 1} из ${n}. </span><span class="qstep__q">${esc(s.ask)}</span></legend>${s.hint ? `<p class="qstep__hint">${esc(s.hint)}</p>` : ""}<div class="qopts qopts--${s.options.length > 6 ? "many" : s.options.length > 3 ? "some" : "few"}">${opts}</div></fieldset>`;
  }).join("");
  const body = `<div class="quizbox"><div class="quiz" data-quiz>
    <form class="quiz__form" data-quiz-form aria-label="${esc(D.title)}">
      <div class="quiz__top"><div class="quiz__progress" aria-hidden="true">${D.steps.map((s) => `<i data-bar="${s.id}"></i>`).join("")}</div><div class="quiz__nav"><button class="quiz__arrow" type="button" aria-label="Назад" data-quiz-back>${icon("arrow-left")}</button><button class="quiz__arrow" type="submit" aria-label="Дальше" data-quiz-next>${icon("arrow-right")}</button></div></div>
      <div class="quiz__steps">${steps}</div>
      <p class="quiz__b2b"><a class="iconlink" href="${href(ctx, D.b2b.href)}">${icon("arrow-steps")}<span>${esc(D.b2b.text)}: ${esc(D.b2b.hint)}</span></a></p>
    </form>
    <section class="quiz__result" data-quiz-result hidden aria-labelledby="quiz-summary"><h3 class="sr" id="quiz-summary" tabindex="-1">Ваши ответы</h3><dl class="qres__answers" data-quiz-answers></dl><div class="qres__actions"><button class="btn btn--text" type="button" data-quiz-show>Показать в каталоге</button><button class="btn btn--text btn--line" type="button" data-quiz-again>Пройти заново</button></div></section>
    <script type="application/json" id="quiz-data">${JSON.stringify(D).replace(/</g, "\\u003c")}</script>
  </div></div>`;
  return dialog({ id: "quiz", title: "Подобрать кофе", extra: "dialog--quiz", body });
}
