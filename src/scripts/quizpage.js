// Quiz dialog controller on the catalog page (localStorage "qq-taste" + "qq:taste" event).
import { result, answered } from "./quiz.js";
import { focusFrom } from "./ui.js";
import { saveTaste, loadTaste } from "./tastesaved.js";
import { esc } from "./util.js";

export function initQuiz() {
  const root = document.querySelector("[data-quiz]"), dialog = root.closest("dialog");
  const D = JSON.parse(document.getElementById("quiz-data").textContent);
  const form = root.querySelector("[data-quiz-form]"), res = root.querySelector("[data-quiz-result]");
  const steps = [...form.querySelectorAll("[data-step]")], bars = [...form.querySelectorAll("[data-bar]")];
  const back = form.querySelector("[data-quiz-back]"), next = form.querySelector("[data-quiz-next]");
  const IDS = D.steps.map((s) => s.id), coffee = new Map(D.coffees.map((c) => [c.slug, c]));
  root.setAttribute("data-js", "");

  const saved = loadTaste();
  const S = { a: saved ? { ...saved.answers } : {}, at: saved && answered(saved.answers, D) >= IDS.length ? null : 0 };
  let changedAt = 0, arrow = false, mine = false, last = null;
  const tooSoon = () => performance.now() - changedAt < 350;
  const go = (at, moved = true) => { S.at = at; draw(moved); };
  const show = () => { dispatchEvent(new CustomEvent("qq:taste", { detail: { taste: last, show: true } })); if (dialog.open) dialog.querySelector("[data-dialog-close]").click(); };

  function draw(moved) {
    const done = answered(S.a, D);
    if (S.at == null && done < IDS.length) S.at = done;
    for (const s of steps) for (const r of s.querySelectorAll("input")) r.checked = S.a[s.dataset.step] === r.value;
    if (S.at == null) {
      const a = S.a, r = result(a, D);
      last = { answers: { ...a }, region: r.region, mode: r.mode, picks: r.picks.map((p) => ({ slug: p.slug, label: p.label, name: coffee.get(p.slug).name })) };
      if (mine) { mine = false; saveTaste(last); return show(); }
      form.hidden = true; res.hidden = false;
      res.querySelector("[data-quiz-answers]").innerHTML = D.steps.map((s) => `<div class="qres__row"><dt>${esc(s.ask)}</dt><dd>${esc(s.options.find((x) => x.id === a[s.id])?.ru || "")}</dd></div>`).join("");
      dispatchEvent(new CustomEvent("qq:taste", { detail: { taste: last } }));
      if (moved) { focusFrom(res.querySelector("#quiz-summary")); dialog.scrollTop = 0; }
      return;
    }
    const cur = (S.at = Math.min(S.at, done));
    form.hidden = false; res.hidden = true;
    steps.forEach((s, k) => { s.hidden = false; s.toggleAttribute("data-off", k !== cur); s.inert = k !== cur; });
    bars.forEach((b, k) => b.toggleAttribute("data-on", k <= cur));
    back.disabled = cur === 0; next.disabled = !S.a[IDS[cur]]; changedAt = performance.now();
    if (moved) { focusFrom(steps[cur].querySelector("legend")); dialog.scrollTop = 0; }
  }
  const advance = () => { mine = true; go(S.at === IDS.length - 1 ? (answered(S.a, D) >= IDS.length ? null : answered(S.a, D)) : S.at + 1); };

  form.addEventListener("keydown", (e) => { arrow = /^Arrow/.test(e.key) && e.target.matches(".qopt__input"); });
  form.addEventListener("pointerdown", () => { arrow = false; });
  form.addEventListener("change", (e) => {
    const s = e.target.closest("[data-step]"); if (!s) return;
    if (tooSoon() && !arrow) return draw(false);
    S.a[s.dataset.step] = e.target.value;
    if (arrow) { arrow = false; mine = true; next.disabled = false; return; }
    advance();
  });
  form.addEventListener("click", (e) => {
    const inp = e.target.closest(".qopt__input"); if (!inp || !e.detail || tooSoon()) return;
    const s = inp.closest("[data-step]");
    if (S.a[s.dataset.step] === inp.value && +s.dataset.i === S.at) advance();
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); if (S.a[IDS[S.at]]) advance(); });
  back.addEventListener("click", () => { if (S.at > 0) go(S.at - 1); });
  res.querySelector("[data-quiz-again]").addEventListener("click", () => { S.a = {}; go(0); });
  res.querySelector("[data-quiz-show]").addEventListener("click", show);
  new MutationObserver(() => { if (dialog.open) draw(true); }).observe(dialog, { attributes: true, attributeFilter: ["open"] });
  draw(false);
  const q = new URLSearchParams(location.search);
  if (q.has("quiz")) { q.delete("quiz"); history.replaceState(history.state, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); dialog.showModal(); }
}
