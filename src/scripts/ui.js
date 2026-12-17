// Shared UI behaviours: keyboard focus tracking, toggles, dialogs, tabs, copy/soon, menus, hero video, wall belts, buybar height, review form.
import { ioRoot } from "./scroller.js";
import { toast } from "./shop.js";

let keyed = false;
const setKey = (on) => { keyed = on; document.documentElement.toggleAttribute("data-keyed", on); };
addEventListener("keydown", (e) => { if (!e.metaKey && !e.altKey && !e.ctrlKey && !keyed) setKey(true); }, true);
addEventListener("pointerdown", () => { if (keyed) setKey(false); }, true);
export const focusFrom = (el, opts = {}) => el?.focus({ preventScroll: true, ...opts, focusVisible: keyed });

export function initUi() {
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-toggle]"), c = e.target.closest("[data-copy]"), s = e.target.closest("[data-soon]");
    if (t) { const el = document.getElementById(t.getAttribute("aria-controls")); if (el) { const open = t.getAttribute("aria-expanded") !== "true"; t.setAttribute("aria-expanded", String(open)); "reveal" in el.dataset ? el.toggleAttribute("data-open", open) : (el.hidden = !open); } }
    if (c) navigator.clipboard?.writeText(c.dataset.copy).then(() => toast("Скопировано"), () => toast(c.dataset.copy)) ?? toast(c.dataset.copy);
    if (s) toast(s.dataset.soon);
  });

  const dialogs = document.querySelectorAll("[data-dialog-box]");
  if (dialogs.length) {
    let pushed = null;
    const close = (d) => {
      if (!d?.open) return; d.close();
      if (pushed === d) { pushed = null; history.back(); }
      else if (d.hasAttribute("data-open-on-load")) { d.removeAttribute("data-open-on-load"); if (d.dataset.home) { history.replaceState(null, "", d.dataset.home); if (d.dataset.homeTitle) document.title = d.dataset.homeTitle; } }
    };
    document.addEventListener("click", (e) => {
      const o = e.target.closest("[data-dialog]"), d = o && document.getElementById(o.dataset.dialog), x = e.target.closest("[data-dialog-close]");
      if (d) {
        e.preventDefault();
        if (o.href && o.href !== location.href) { history.replaceState({ dialog: null }, ""); history.pushState({ dialog: d.id }, "", o.href); pushed = d; }
        if (o.dataset.topic) { const f = d.querySelector("[data-topic-field]"), ttl = d.querySelector("[data-dialog-title]"); if (f) f.value = o.dataset.topic; if (ttl && o.dataset.title) ttl.textContent = o.dataset.title; }
        if (!d.open) d.showModal();
      }
      if (x) close(x.closest("dialog"));
    });
    for (const d of dialogs) {
      d.addEventListener("click", (e) => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(d); });
      d.addEventListener("cancel", (e) => { e.preventDefault(); close(d); });
      if (d.hasAttribute("data-open-on-load")) d.showModal();
    }
    addEventListener("popstate", (e) => {
      for (const d of dialogs) if (d.open && pushed === d) { pushed = null; d.close(); }
      const d = e.state?.dialog && document.getElementById(e.state.dialog); if (d && !d.open) { pushed = d; d.showModal(); }
    });
    for (const f of document.querySelectorAll("[data-request]")) f.addEventListener("submit", (e) => { e.preventDefault(); if (!f.reportValidity()) return; toast("Форма пока не отправляется — напишите нам на sales@qqcoffee.ru"); close(f.closest("dialog")); f.reset(); });
    for (const f of document.querySelectorAll("[data-review-form]")) {
      const req = [...f.querySelectorAll('input[name="method"], input[name="bright"], input[name="body"]')];
      f.addEventListener("change", (e) => { if (e.target.name === "issue") for (const i of req) i.required = false; });
      f.addEventListener("submit", (e) => { e.preventDefault(); if (!f.reportValidity()) return; toast("Пока не отправляется: у сайта ещё нет магазина"); close(f.closest("dialog")); f.reset(); for (const i of req) i.required = true; });
    }
  }

  for (const list of document.querySelectorAll("[data-tabs]")) {
    const btns = [...list.querySelectorAll('[role="tab"]')], pick = (b, focus) => {
      for (const x of btns) { const on = x === b; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute("aria-controls")).hidden = !on; }
      if (focus) b.focus();
    };
    list.addEventListener("click", (e) => { const b = e.target.closest('[role="tab"]'); if (b) pick(b); });
    list.addEventListener("keydown", (e) => { const i = btns.indexOf(document.activeElement), j = i >= 0 ? { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: btns.length - 1 }[e.key] : null; if (j != null) { e.preventDefault(); pick(btns[(j + btns.length) % btns.length], true); } });
  }

  const cells = [...document.querySelectorAll("details.filter")];
  if (cells.length) {
    cells.forEach((d) => {
      d.addEventListener("toggle", () => {
        if (!d.open) return;
        cells.forEach((o) => o !== d && (o.open = false));
        const p = d.querySelector(".filter__options"), edge = (d.closest("form") || document.documentElement).getBoundingClientRect().right;
        p.style.left = p.style.right = "";
        if (p.getBoundingClientRect().right > edge + 1) { p.style.left = "auto"; p.style.right = "-1px"; }
        d.toggleAttribute("data-down", d.classList.contains("filter--up") && p.getBoundingClientRect().top < (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 48));
      });
      d.addEventListener("focusout", (e) => { const to = e.relatedTarget; if (d.open && to && !d.contains(to) && !to.contains(d)) d.open = false; });
      if (!d.querySelector('input[type="radio"]')) return;
      let ptr = false;
      const val = !d.closest("[data-filters]") && d.querySelector("[data-filter-value]"), write = () => { const on = val && d.querySelector("input:checked"); if (on) val.textContent = on.nextElementSibling.textContent; };
      d.addEventListener("pointerdown", () => { ptr = true; });
      d.addEventListener("change", () => { write(); if (ptr) d.open = false; ptr = false; });
      d.addEventListener("keydown", (e) => { ptr = false; if (val && e.key === "Enter" && e.target.matches("input")) { e.preventDefault(); d.open = false; focusFrom(d.querySelector("summary")); } });
      write();
    });
    document.addEventListener("click", (e) => { if (!e.target.closest("details.filter")) cells.forEach((d) => (d.open = false)); });
    document.addEventListener("keydown", (e) => { const open = e.key === "Escape" && cells.find((d) => d.open); if (open) { open.open = false; focusFrom(open.querySelector("summary")); } });
  }

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  for (const v of document.querySelectorAll("[data-hero-video]")) {
    let seen = false; const sync = () => (seen && !calm.matches && !navigator.connection?.saveData ? v.play().catch(() => {}) : v.pause());
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }).observe(v); calm.addEventListener("change", sync);
  }
  const wall = document.querySelector("[data-wall]");
  if (wall && !calm.matches && "IntersectionObserver" in window) {
    let k = 0, timer = 0, seen = false;
    const step = () => {
      const belts = [...wall.querySelectorAll("[data-wall-belt]")].filter((b) => b.offsetParent), strip = belts.length && belts[k++ % belts.length].firstElementChild, [first, second] = strip ? strip.children : [];
      if (!second || "go" in strip.dataset) return;
      strip.dataset.go = ""; strip.style.transform = `translateY(${first.offsetTop - second.offsetTop}px)`;
      let done = false;
      const settle = () => { if (done) return; done = true; strip.removeEventListener("transitionend", onEnd); delete strip.dataset.go; strip.append(first); strip.style.transform = ""; };
      const onEnd = (e) => { if (e.target === strip) settle(); };
      strip.addEventListener("transitionend", onEnd); setTimeout(settle, 2000);
    };
    const run = () => { if (!timer && seen && !document.hidden) timer = setInterval(step, 1500); }, rest = () => { clearInterval(timer); timer = 0; };
    new IntersectionObserver((ls) => { seen = ls.some((e) => e.isIntersecting); seen ? run() : rest(); }, { root: ioRoot, threshold: 0.25 }).observe(wall);
    document.addEventListener("visibilitychange", () => (document.hidden ? rest() : run()));
  }
  const bar = document.querySelector("[data-buybar]");
  if (bar) { const sync = () => document.documentElement.style.setProperty("--buybar-h", bar.offsetHeight + "px"); sync(); new ResizeObserver(sync).observe(bar); }
}
