// Quiz dialog controller on the catalog page (localStorage "qq-taste" + "qq:taste" event).
import { $, $$, focusFrom } from "./dom.js";
import { result, answered } from "./quiz.js";
import { loadTaste, saveTaste } from "./storage.js";
import { esc } from "./util.js";

export function initQuiz() {
  const root = $("[data-quiz]");
  const dataScript = document.getElementById("quiz-data");
  if (!root || !dataScript) return;

  const dialog = root.closest("dialog");
  const data = JSON.parse(dataScript.textContent);
  const form = $("[data-quiz-form]", root);
  const resultBox = $("[data-quiz-result]", root);
  const steps = $$("[data-step]", form);
  const bars = $$("[data-bar]", form);
  const backBtn = $("[data-quiz-back]", form);
  const nextBtn = $("[data-quiz-next]", form);

  const stepIds = data.steps.map((s) => s.id);
  const coffeeBySlug = new Map(data.coffees.map((c) => [c.slug, c]));
  root.setAttribute("data-js", "");

  const saved = loadTaste();
  const state = {
    answers: saved ? { ...saved.answers } : {},
    step: saved && answered(saved.answers, data) >= stepIds.length ? null : 0
  };

  let stepChangedAt = 0;
  let viaArrowKey = false;
  let userAnswered = false;
  let latestTaste = null;

  const isDebounceWindow = () => performance.now() - stepChangedAt < 350;
  const goTo = (stepIdx, moveFocus = true) => {
    state.step = stepIdx;
    draw(moveFocus);
  };

  const applyToCatalogAndClose = () => {
    dispatchEvent(new CustomEvent("qq:taste", { detail: { taste: latestTaste, show: true } }));
    if (dialog?.open) {
      const closeBtn = dialog.querySelector("[data-dialog-close]");
      if (closeBtn) closeBtn.click();
      else dialog.close();
    }
  };

  function draw(moveFocus, notifyCatalog = false) {
    const completed = answered(state.answers, data);
    if (state.step == null && completed < stepIds.length) state.step = completed;

    for (const stepEl of steps) {
      for (const radio of $$("input", stepEl)) {
        radio.checked = state.answers[stepEl.dataset.step] === radio.value;
      }
    }

    if (state.step == null) {
      const outcome = result(state.answers, data);
      latestTaste = {
        answers: { ...state.answers },
        region: outcome.region,
        mode: outcome.mode,
        picks: outcome.picks.map((p) => ({
          slug: p.slug,
          label: p.label,
          name: coffeeBySlug.get(p.slug)?.name || p.slug
        }))
      };
      if (userAnswered) {
        userAnswered = false;
        saveTaste(latestTaste);
        applyToCatalogAndClose();
        return;
      }

      form.hidden = true;
      resultBox.hidden = false;
      $("[data-quiz-answers]", resultBox).innerHTML = data.steps
        .map((step) => {
          const opt = step.options.find((o) => o.id === state.answers[step.id]);
          return `<div class="qres__row"><dt>${esc(step.ask)}</dt><dd>${esc(opt?.ru || "")}</dd></div>`;
        })
        .join("");

      if (notifyCatalog) {
        dispatchEvent(new CustomEvent("qq:taste", { detail: { taste: latestTaste } }));
      }
      if (moveFocus) {
        focusFrom($("#quiz-summary", resultBox));
        if (dialog) dialog.scrollTop = 0;
      }
      return;
    }

    const current = (state.step = Math.min(state.step, completed));
    form.hidden = false;
    resultBox.hidden = true;
    steps.forEach((stepEl, idx) => {
      stepEl.hidden = false;
      stepEl.toggleAttribute("data-off", idx !== current);
      stepEl.inert = idx !== current;
    });
    bars.forEach((bar, idx) => bar.toggleAttribute("data-on", idx <= current));
    backBtn.disabled = current === 0;
    nextBtn.disabled = !state.answers[stepIds[current]];
    stepChangedAt = performance.now();

    if (moveFocus) {
      focusFrom($("legend", steps[current]));
      if (dialog) dialog.scrollTop = 0;
    }
  }

  const advance = () => {
    userAnswered = true;
    const isLast = state.step === stepIds.length - 1;
    const nextStep = isLast
      ? answered(state.answers, data) >= stepIds.length
        ? null
        : answered(state.answers, data)
      : state.step + 1;
    goTo(nextStep);
  };

  form.addEventListener("keydown", (e) => {
    viaArrowKey = /^Arrow/.test(e.key) && e.target.matches(".qopt__input");
  });
  form.addEventListener("pointerdown", () => {
    viaArrowKey = false;
  });

  form.addEventListener("change", (e) => {
    const stepEl = e.target.closest("[data-step]");
    if (!stepEl) return;
    if (isDebounceWindow() && !viaArrowKey) {
      draw(false);
      return;
    }
    state.answers[stepEl.dataset.step] = e.target.value;
    if (viaArrowKey) {
      viaArrowKey = false;
      userAnswered = true;
      nextBtn.disabled = false;
      return;
    }
    advance();
  });

  form.addEventListener("click", (e) => {
    const input = e.target.closest(".qopt__input");
    if (!input || !e.detail || isDebounceWindow()) return;
    const stepEl = input.closest("[data-step]");
    if (stepEl && state.answers[stepEl.dataset.step] === input.value && Number(stepEl.dataset.i) === state.step) {
      advance();
    }
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (state.answers[stepIds[state.step]]) advance();
  });
  backBtn.addEventListener("click", () => {
    if (state.step > 0) goTo(state.step - 1);
  });
  $("[data-quiz-again]", resultBox)?.addEventListener("click", () => {
    state.answers = {};
    goTo(0);
  });
  $("[data-quiz-show]", resultBox)?.addEventListener("click", applyToCatalogAndClose);

  if (dialog) {
    new MutationObserver(() => {
      if (dialog.open) draw(true);
    }).observe(dialog, { attributes: true, attributeFilter: ["open"] });
  }

  const query = new URLSearchParams(location.search);
  if (query.has("quiz") && dialog) {
    query.delete("quiz");
    const qs = query.toString();
    history.replaceState(history.state, "", location.pathname + (qs ? `?${qs}` : "") + location.hash);
    dialog.showModal();
  } else {
    draw(false, true);
  }
}
