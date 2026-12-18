// Shared UI behaviours: toggles, clipboard/soon notices, dialogs, ARIA tabs, filter menus, and buybar height.
import { $, $$, cssPx, focusFrom, toast } from "./dom.js";

function initGlobalClicks() {
  document.addEventListener("click", (e) => {
    const toggleBtn = e.target.closest("[data-toggle]");
    if (toggleBtn) {
      const targetEl = document.getElementById(toggleBtn.getAttribute("aria-controls") || "");
      if (targetEl) {
        const open = toggleBtn.getAttribute("aria-expanded") !== "true";
        toggleBtn.setAttribute("aria-expanded", String(open));
        if ("reveal" in targetEl.dataset) targetEl.toggleAttribute("data-open", open);
        else targetEl.hidden = !open;
      }
    }

    const copyBtn = e.target.closest("[data-copy]");
    if (copyBtn) {
      const text = copyBtn.dataset.copy || "";
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(
          () => toast("Скопировано"),
          () => toast(text)
        );
      } else {
        toast(text);
      }
    }

    const soonBtn = e.target.closest("[data-soon]");
    if (soonBtn && soonBtn.dataset.soon) {
      toast(soonBtn.dataset.soon);
    }
  });
}

function initDialogs() {
  const dialogs = $$("[data-dialog-box]");
  if (!dialogs.length) return;

  let pushedDialog = null;

  const closeDialog = (dialog) => {
    if (!dialog?.open) return;
    dialog.close();
    if (pushedDialog === dialog) {
      pushedDialog = null;
      history.back();
    } else if (dialog.hasAttribute("data-open-on-load")) {
      dialog.removeAttribute("data-open-on-load");
      if (dialog.dataset.home) {
        history.replaceState(history.state, "", dialog.dataset.home);
        if (dialog.dataset.homeTitle) document.title = dialog.dataset.homeTitle;
      }
    }
  };

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-dialog]");
    const dialog = trigger && document.getElementById(trigger.dataset.dialog || "");
    if (dialog) {
      e.preventDefault();
      if (trigger.href && trigger.href !== location.href) {
        history.replaceState({ ...(history.state || {}), dialog: null }, "");
        history.pushState({ ...(history.state || {}), dialog: dialog.id }, "", trigger.href);
        pushedDialog = dialog;
      }
      if (trigger.dataset.topic) {
        const topicField = $("[data-topic-field]", dialog);
        const titleEl = $("[data-dialog-title]", dialog);
        if (topicField) topicField.value = trigger.dataset.topic;
        if (titleEl && trigger.dataset.title) titleEl.textContent = trigger.dataset.title;
      }
      if (!dialog.open) dialog.showModal();
    }

    const closeBtn = e.target.closest("[data-dialog-close]");
    if (closeBtn) closeDialog(closeBtn.closest("dialog"));
  });

  for (const dialog of dialogs) {
    let backdropPress = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    dialog.addEventListener("pointerdown", (e) => {
      backdropPress = e.target === dialog && isOutside(e);
    });
    dialog.addEventListener("click", (e) => {
      if (backdropPress && e.target === dialog && isOutside(e)) closeDialog(dialog);
      backdropPress = false;
    });
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      closeDialog(dialog);
    });
    if (dialog.hasAttribute("data-open-on-load")) dialog.showModal();
  }

  addEventListener("popstate", (e) => {
    for (const dialog of dialogs) {
      if (dialog.open && pushedDialog === dialog) {
        pushedDialog = null;
        dialog.close();
      }
    }
    const nextDialog = e.state?.dialog && document.getElementById(e.state.dialog);
    if (nextDialog && !nextDialog.open) {
      pushedDialog = nextDialog;
      nextDialog.showModal();
    }
  });

  for (const form of $$("[data-request]")) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      toast("Форма пока не отправляется — напишите нам на sales@qqcoffee.ru");
      closeDialog(form.closest("dialog"));
      form.reset();
    });
  }

  for (const form of $$("[data-review-form]")) {
    const requiredInputs = $$('input[name="method"], input[name="bright"], input[name="body"]', form);
    let activeIssue = null;
    const syncRequired = () => {
      const hasIssue = !!$('input[name="issue"]:checked', form);
      for (const inp of requiredInputs) inp.required = !hasIssue;
    };
    form.addEventListener("pointerdown", (e) => {
      const inp = e.target.closest("label")?.querySelector('input[name="issue"]');
      activeIssue = inp?.checked ? inp : null;
    });
    form.addEventListener("click", (e) => {
      const inp = e.target.closest('input[name="issue"]');
      if (inp && inp === activeIssue) {
        inp.checked = false;
        syncRequired();
      }
      activeIssue = null;
    });
    form.addEventListener("change", (e) => {
      if (e.target.name === "issue") syncRequired();
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      toast("Пока не отправляется: у сайта ещё нет магазина");
      closeDialog(form.closest("dialog"));
      form.reset();
      syncRequired();
    });
  }
}

function initTabs() {
  for (const list of $$("[data-tabs]")) {
    const buttons = $$('[role="tab"]', list);
    const selectTab = (btn, moveFocus) => {
      for (const tab of buttons) {
        const active = tab === btn;
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
        const panel = document.getElementById(tab.getAttribute("aria-controls") || "");
        if (panel) panel.hidden = !active;
      }
      if (moveFocus) focusFrom(btn);
    };

    list.addEventListener("click", (e) => {
      const btn = e.target.closest('[role="tab"]');
      if (btn) selectTab(btn, false);
    });
    list.addEventListener("keydown", (e) => {
      const idx = buttons.indexOf(document.activeElement);
      if (idx < 0) return;
      const targets = { ArrowRight: idx + 1, ArrowLeft: idx - 1, Home: 0, End: buttons.length - 1 };
      const nextIdx = targets[e.key];
      if (nextIdx == null) return;
      e.preventDefault();
      selectTab(buttons[(nextIdx + buttons.length) % buttons.length], true);
    });
  }
}

function initMenus() {
  const menus = $$("details.filter");
  if (!menus.length) return;

  for (const menu of menus) {
    menu.addEventListener("toggle", () => {
      if (!menu.open) return;
      for (const other of menus) {
        if (other !== menu) other.open = false;
      }
      const panel = $(".filter__options", menu);
      if (!panel) return;
      const rightEdge = (menu.closest("form") || document.documentElement).getBoundingClientRect().right;
      panel.style.left = "";
      panel.style.right = "";
      if (panel.getBoundingClientRect().right > rightEdge + 1) {
        panel.style.left = "auto";
        panel.style.right = "-1px";
      }
      const navHeight = cssPx("--nav-h", 48);
      menu.toggleAttribute("data-down", menu.classList.contains("filter--up") && panel.getBoundingClientRect().top < navHeight);
    });

    menu.addEventListener("focusout", (e) => {
      const next = e.relatedTarget;
      if (menu.open && next && !menu.contains(next) && !next.contains(menu)) menu.open = false;
    });

    if (!$('input[type="radio"]', menu)) continue;
    let fromPointer = false;
    const valueEl = !menu.closest("[data-filters]") && $("[data-filter-value]", menu);
    const syncLabel = () => {
      const checked = valueEl && $("input:checked", menu);
      const label = checked?.nextElementSibling?.textContent;
      if (label) valueEl.textContent = label;
    };

    menu.addEventListener("pointerdown", () => {
      fromPointer = true;
    });
    menu.addEventListener("change", () => {
      syncLabel();
      if (fromPointer) menu.open = false;
      fromPointer = false;
    });
    menu.addEventListener("keydown", (e) => {
      fromPointer = false;
      if (valueEl && e.key === "Enter" && e.target.matches("input")) {
        e.preventDefault();
        menu.open = false;
        focusFrom($("summary", menu));
      }
    });
    syncLabel();
  }

  document.addEventListener("click", (e) => {
    if (!e.target.closest("details.filter")) {
      for (const menu of menus) menu.open = false;
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = menus.find((m) => m.open);
    if (open) {
      open.open = false;
      focusFrom($("summary", open));
    }
  });
}

function initBuybarHeight() {
  const buybar = $("[data-buybar]");
  if (!buybar) return;
  const sync = () => document.documentElement.style.setProperty("--buybar-h", `${buybar.offsetHeight}px`);
  sync();
  new ResizeObserver(sync).observe(buybar);
}

export function initUi() {
  initGlobalClicks();
  initDialogs();
  initTabs();
  initMenus();
  initBuybarHeight();
}
