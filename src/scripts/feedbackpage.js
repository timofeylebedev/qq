// Account feedback UI: order forms, taste map hover/tap tips, next-coffee picks, and localStorage sync.
import F from "../data/feedback.json";
import { $, $$, focusFrom, siteRoot } from "./dom.js";
import { stateOf, replyOf, rowOf, promptOf, purchaseOf, replyHtml, setFor } from "./feedback.js";
import { STORAGE_KEYS, loadFeedback, loadLocal, loadTaste, saveFeedback, saveLocal } from "./storage.js";
import { AXES } from "./taste.js";
import { esc } from "./util.js";

const kindOf = (answer) => (answer.issue || answer.kind === "issue" ? "issue" : "taste");

export function initFeedback() {
  const host = $("[data-fb-account]");
  if (!host) return;

  const account = JSON.parse(host.dataset.fbAccount);
  const today = account.today || new Date().toISOString().slice(0, 10);
  const quizRegion = loadTaste()?.region || null;
  const coffeeBySlug = new Map(F.coffees.map((c) => [c.slug, c]));

  let localAnswers = loadFeedback()?.answers || [];
  let state;

  $("[data-fb-prompt-close]")?.addEventListener("click", (e) => {
    const promptEl = e.currentTarget.closest("[data-fb-prompt]");
    if (!promptEl) return;
    saveLocal(STORAGE_KEYS.fbClosed, promptEl.dataset.fbKey);
    promptEl.hidden = true;
  });

  const recompute = () => {
    const merged = new Map(account.answers.map((a) => [`${a.order}/${a.slug}/${kindOf(a)}`, a]));
    for (const ans of localAnswers) {
      const key = `${ans.order}/${ans.slug}/${kindOf(ans)}`;
      if (ans.cleared) merged.delete(key);
      else merged.set(key, ans);
    }
    state = stateOf(account, [...merged.values()], F, { quiz: quizRegion });
  };

  const persistLocal = () => {
    saveFeedback({ answers: localAnswers, region: state.st.region });
  };

  const renderForms = () => {
    const prefix = siteRoot();
    for (const form of $$("[data-fb-form]")) {
      const answer = state.byKey.get(`${form.dataset.order}/${form.dataset.slug}`);
      const askBox = $("[data-fb-ask]", form);
      const replyBox = $("[data-fb-reply]", form);
      if (answer && !form.hasAttribute("data-editing")) {
        const reply = replyOf(state, account, answer, F);
        replyBox.innerHTML = reply ? replyHtml(reply, form.dataset.slug, F, prefix) : "";
        replyBox.hidden = false;
        askBox.hidden = true;
      } else {
        replyBox.hidden = true;
        askBox.hidden = false;
      }
    }
  };

  function renderAll() {
    recompute();
    renderForms();
    const prefix = esc(siteRoot());

    for (const el of $$("[data-fb-row]")) {
      const order = account.orders.find((o) => o.id === el.dataset.fbRow);
      if (!order) continue;
      const row = rowOf(state, order, today, F);
      el.className = `orow__fb orow__fb--${row.kind}`;
      el.innerHTML =
        row.kind === "ask"
          ? `<a class="orow__fblink" href="${prefix}account/orders/${encodeURIComponent(order.id)}/#feedback">${esc(row.text)}</a>`
          : esc(row.text);
    }

    for (const el of $$("[data-fb-card]")) {
      const slug = el.dataset.fbCard;
      const card = purchaseOf(state, account, slug, today, F);
      el.className = `pcard__fb pcard__fb--${card.kind}`;
      el.innerHTML =
        card.kind === "later"
          ? esc(card.text)
          : `<a class="link" href="${prefix}account/orders/${encodeURIComponent(card.order)}/#fb-${encodeURIComponent(card.order)}-${encodeURIComponent(slug)}">${esc(card.text)}</a>`;
    }

    const promptEl = $("[data-fb-prompt]");
    if (promptEl) {
      const prompt = promptOf(state, account, today, F);
      promptEl.hidden = !prompt || loadLocal(STORAGE_KEYS.fbClosed, "") === prompt.key;
      if (prompt) {
        promptEl.dataset.fbKey = prompt.key;
        $("[data-fb-prompt-title]", promptEl).textContent = prompt.title;
        $("[data-fb-prompt-link]", promptEl).setAttribute(
          "href",
          `${siteRoot()}account/orders/${encodeURIComponent(prompt.order)}/#feedback`
        );
      }
    }

    const mapEl = $("[data-fb-map]");
    if (mapEl) {
      const r = state.area;
      const latest = state.trail.at(-1);
      const ellipse = $("[data-fb-area]", mapEl);
      ellipse.setAttribute("cx", (r.u * 110).toFixed(2));
      ellipse.setAttribute("cy", (r.v * 100).toFixed(2));
      ellipse.setAttribute("rx", Math.max(3, r.ru * 110).toFixed(2));
      ellipse.setAttribute("ry", Math.max(3, r.rv * 100).toFixed(2));
      $("[data-fb-trail]", mapEl).setAttribute(
        "points",
        state.trail.map((pt) => `${(pt.u * 110).toFixed(2)},${(pt.v * 100).toFixed(2)}`).join(" ")
      );
      $("[data-fb-now]", mapEl).setAttribute(
        "transform",
        `translate(${(latest.u * 110).toFixed(2)} ${(latest.v * 100).toFixed(2)})`
      );
    }

    const nextSection = $("[data-fb-next]");
    if (nextSection) {
      $("[data-fb-lead]", nextSection).textContent = state.next.lead;
      const grid = $(".next__grid", nextSection);
      const items = new Map($$("[data-fb-item]", grid).map((el) => [el.dataset.fbItem, el]));
      for (const el of items.values()) el.hidden = true;
      for (const pick of state.next.picks) {
        const el = items.get(pick.slug);
        if (!el) continue;
        $("[data-fb-tag]", el).textContent = pick.label;
        $(".card__text", el).textContent = pick.text;
        const set = setFor(coffeeBySlug.get(pick.slug), state.opts.method, state.need);
        const link = $(".card__link", el);
        link.dataset.href ||= link.getAttribute("href");
        link.setAttribute("href", `${link.dataset.href}?${new URLSearchParams({ roast: set.roast, grind: set.grind })}`);
        for (const inp of $$("[data-set]", el)) inp.value = set[inp.dataset.set] || "";
        el.hidden = false;
        grid.append(el);
      }
    }
  }

  // Taste map interactive hover/tap/keyboard coffee preview cards.
  const mapBox = $("[data-fb-map] .mymap__box");
  if (mapBox) {
    let activeTip = null;
    let activeDot = null;
    let hideTimer = 0;
    let lastPointerType = "mouse";

    const hideTip = () => {
      clearTimeout(hideTimer);
      if (activeTip) activeTip.hidden = true;
      activeDot?.classList.remove("is-on");
      activeTip = null;
      activeDot = null;
    };
    const scheduleHide = () => {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(hideTip, 180);
    };
    const showTip = (dot) => {
      clearTimeout(hideTimer);
      const tip = $(`[data-tip="${CSS.escape(dot.dataset.dot || "")}"]`, mapBox);
      if (activeTip && activeTip !== tip) activeTip.hidden = true;
      activeDot?.classList.remove("is-on");
      if (!tip) return;
      tip.hidden = false;
      activeTip = tip;
      activeDot = dot;
      dot.classList.add("is-on");

      const boxRect = mapBox.getBoundingClientRect();
      const ptRect = $(".mymap__pt", dot).getBoundingClientRect();
      const left = Math.max(0, Math.min(boxRect.width - tip.offsetWidth, ptRect.left + ptRect.width / 2 - boxRect.left - tip.offsetWidth / 2));
      const top = ptRect.top - boxRect.top - tip.offsetHeight - 6;
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    };

    for (const dot of $$("[data-dot]", mapBox)) {
      dot.addEventListener("pointerenter", (e) => {
        lastPointerType = e.pointerType;
        if (e.pointerType !== "touch") showTip(dot);
      });
      dot.addEventListener("pointerleave", (e) => {
        if (e.pointerType !== "touch") scheduleHide();
      });
      dot.addEventListener("focus", () => showTip(dot));
      dot.addEventListener("blur", () => {
        if (lastPointerType !== "touch") scheduleHide();
      });
      dot.addEventListener("click", (e) => {
        if (lastPointerType === "touch" && activeDot !== dot) {
          e.preventDefault();
          showTip(dot);
        }
      });
    }

    for (const tip of $$("[data-tip]", mapBox)) {
      tip.addEventListener("pointerenter", () => clearTimeout(hideTimer));
      tip.addEventListener("pointerleave", (e) => {
        if (e.pointerType !== "touch") scheduleHide();
      });
    }

    document.addEventListener("pointerdown", (e) => {
      if (activeTip && !e.target.closest?.("[data-dot], [data-tip]")) hideTip();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && activeTip) hideTip();
    });
  }

  const syncFormConstraints = (form) => {
    const checkedIssue = $('input[name="issue"]:checked', form);
    for (const radio of $$('.fb__row input[type="radio"]', form)) {
      radio.required = !checkedIssue;
    }
    const needBox = $("[data-fb-need]", form);
    if (needBox) needBox.hidden = checkedIssue?.value !== "grind";
    if (checkedIssue) {
      const otherDetails = $(".fb__other", form);
      if (otherDetails) otherDetails.open = true;
    }
  };

  for (const form of $$("[data-fb-form]")) {
    let checkedBeforePress = null;
    form.addEventListener("pointerdown", (e) => {
      const radio = e.target.closest("label")?.querySelector('input[type="radio"]');
      checkedBeforePress = radio?.checked ? radio : null;
    });
    form.addEventListener("keydown", (e) => {
      if (e.key === " " && e.target.matches('input[type="radio"]') && e.target.checked) {
        e.preventDefault();
        e.target.checked = false;
        syncFormConstraints(form);
      }
    });
    form.addEventListener("click", (e) => {
      const radio = e.target.closest('input[type="radio"]');
      if (radio && radio === checkedBeforePress) {
        radio.checked = false;
        checkedBeforePress = null;
        syncFormConstraints(form);
      } else {
        checkedBeforePress = null;
      }

      if (!e.target.closest("[data-fb-edit]")) return;
      form.setAttribute("data-editing", "");
      renderForms();

      const key = `${form.dataset.order}/${form.dataset.slug}`;
      const tasteAns = state.answers.find((x) => !x.issue && `${x.order}/${x.slug}` === key);
      const issueAns = state.answers.find((x) => x.issue && `${x.order}/${x.slug}` === key);
      const latest = tasteAns || issueAns;

      for (const axis of AXES) {
        for (const inp of $$(`input[name="${axis}"]`, form)) inp.checked = tasteAns?.[axis] === inp.value;
      }
      for (const inp of $$('input[name="issue"]', form)) inp.checked = issueAns?.issue === inp.value;
      for (const inp of $$('input[name="need"]', form)) inp.checked = issueAns?.need === inp.value;
      if (latest?.method) $('select[name="method"]', form).value = latest.method;
      if (latest) $('input[name="milk"]', form).checked = !!latest.milk;

      syncFormConstraints(form);
      focusFrom($("select", form));
    });

    form.addEventListener("change", () => syncFormConstraints(form));

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const issue = fd.get("issue") || null;
      const nowMs = Date.now();
      const timestamp = new Date(nowMs).toISOString();
      const tasteTimestamp = new Date(nowMs + 1).toISOString();
      const base = {
        order: form.dataset.order,
        slug: form.dataset.slug,
        method: fd.get("method") || null,
        milk: fd.get("milk") === "yes"
      };
      const tasteEntry = { ...base, at: tasteTimestamp };
      for (const axis of AXES) {
        const val = fd.get(axis);
        if (val) tasteEntry[axis] = val;
      }
      const hasTaste = !!(tasteEntry.bright && tasteEntry.body);
      if (!issue && !hasTaste) return;

      localAnswers = localAnswers.filter((x) => !(x.order === base.order && x.slug === base.slug));
      localAnswers.push(
        hasTaste ? tasteEntry : { ...base, at: timestamp, kind: "taste", cleared: true },
        issue
          ? { ...base, at: timestamp, issue, ...(issue === "grind" && fd.get("need") ? { need: fd.get("need") } : {}) }
          : { ...base, at: timestamp, kind: "issue", cleared: true }
      );

      form.removeAttribute("data-editing");

      const query = new URLSearchParams(location.search);
      if (query.has("fb")) {
        for (const key of ["fb", ...AXES]) query.delete(key);
        const qs = query.toString();
        history.replaceState(history.state, "", location.pathname + (qs ? `?${qs}` : "") + location.hash);
      }

      renderAll();
      persistLocal();
      focusFrom($("[data-fb-reply]", form));
    });
  }

  recompute();
  const query = new URLSearchParams(location.search);
  const prefillSlug = query.get("fb");
  const targetForm = prefillSlug && $(`[data-fb-form][data-slug="${CSS.escape(prefillSlug)}"]`);
  if (targetForm && !state.byKey.has(`${targetForm.dataset.order}/${prefillSlug}`)) {
    targetForm.setAttribute("data-editing", "");
    for (const axis of AXES) {
      const val = query.get(axis);
      const radio = val && $(`input[name="${axis}"][value="${CSS.escape(val)}"]`, targetForm);
      if (radio) radio.checked = true;
    }
  }

  renderAll();
  if (localAnswers.length) persistLocal();
}
