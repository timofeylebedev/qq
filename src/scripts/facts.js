// Home facts blocks morphing into/out of a shared <dialog> with line-by-line text reveal.
import { focusFrom } from "./ui.js";
import { box as pageBox } from "./scroller.js";

const cssMs = (p) => { const v = getComputedStyle(document.documentElement).getPropertyValue(p).trim(); return parseFloat(v) * (v.endsWith("ms") ? 1 : 1000); };
const T = () => { const cs = getComputedStyle(document.documentElement); return { move: cssMs("--t-move"), out: cssMs("--t-out"), step: Number.isFinite(cssMs("--t-step")) ? cssMs("--t-step") : 120, ease: cs.getPropertyValue("--ease-move").trim(), easeOut: cs.getPropertyValue("--ease-out").trim() }; };
const rect = (el) => el.getBoundingClientRect();
const unwrap = (root) => { for (const w of root.querySelectorAll(".fmodal__word")) w.replaceWith(w.textContent); root.normalize(); };

function byLines(root, t, delay) {
  unwrap(root); const words = [];
  const walk = (el) => {
    for (const n of [...el.childNodes]) {
      if (n.nodeType === 1) { walk(n); continue; }
      if (n.nodeType !== 3 || !n.data.trim()) continue;
      const frag = document.createDocumentFragment();
      for (const part of n.data.split(/([ \t\n]+)/)) {
        if (!part) continue;
        if (/^[ \t\n]+$/.test(part)) frag.append(part);
        else { const w = document.createElement("span"); w.className = "fmodal__word"; w.textContent = part; frag.append(w); words.push(w); }
      }
      n.replaceWith(frag);
    }
  };
  walk(root); if (!t.out) return [];
  const tops = [...new Set(words.map((w) => Math.round(w.offsetTop)))].sort((a, b) => a - b);
  return words.map((w) => w.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: t.out * 1.4, easing: t.easeOut, delay: delay + tops.indexOf(Math.round(w.offsetTop)) * t.step * 0.6, fill: "backwards" }));
}

export function initFacts() {
  const dialog = document.querySelector("[data-facts-modal]"); if (!dialog?.showModal) return;
  const blocks = [...document.querySelectorAll("[data-fact]")], panels = [...dialog.querySelectorAll("[data-fact-panel]")];
  const shell = dialog.querySelector(".fmodal__box"), close = dialog.querySelector("[data-fact-close]"), cross = close.querySelector('[data-morph="plus"]');
  const nav = dialog.querySelector(".fmodal__nav"), steps = [...nav.querySelectorAll("[data-fact-go]")], shorts = JSON.parse(nav.dataset.shorts);
  const part = (r, name) => r.querySelector(`[data-morph="${name}"]`);
  let at = -1, busy = false, wantShut = false, fades = [], ghosts = [];

  const show = (i) => {
    panels.forEach((p, j) => { p.toggleAttribute("data-off", j !== i); p.inert = j !== i; });
    at = i; dialog.setAttribute("aria-labelledby", `fact-${i}-title`);
    [(i + panels.length - 1) % panels.length, (i + 1) % panels.length].forEach((k, s) => { steps[s].dataset.factGo = k; steps[s].querySelector("[data-step-label]").textContent = shorts[k]; });
  };
  const parts = (i) => ["icon", "title", "plus"].map((n) => part(blocks[i], n));
  const hold = (i, on) => { for (const el of parts(i)) el.style.visibility = on ? "hidden" : ""; };
  const unfade = () => { const f = fades; fades = []; f.forEach((a) => a.cancel()); };
  const fade = (i, on, t) => {
    if (!on) hold(i, false);
    for (const el of parts(i)) { const a = el.animate([{ opacity: on ? 1 : 0 }, { opacity: on ? 0 : 1 }], { duration: on ? t.out * 0.5 : t.out, easing: on ? t.ease : t.easeOut }); fades.push(a); if (on) a.finished.then(() => { if (fades.includes(a)) el.style.visibility = "hidden"; }, () => {}); }
  };
  const settle = (anims) => { anims.forEach((a) => a.cancel()); ghosts.forEach((g) => g.remove()); ghosts = []; delete dialog.dataset.morphing; };
  const tidy = () => { unfade(); for (let i = 0; i < blocks.length; i++) hold(i, false); delete document.documentElement.dataset.modal; };

  function morph(i, reverse) {
    const t = T(), b = blocks[i], p = panels[i], B = rect(b), M = rect(shell), dx = B.left - M.left, dy = B.top - M.top, cw = M.width - B.width, ch = M.height - B.height;
    const opts = { duration: t.move, easing: reverse ? t.ease : t.easeOut, fill: "both", direction: reverse ? "reverse" : "normal" }, anims = [];
    dialog.dataset.morphing = "";
    const delta = (el, to, mid = false) => { const a = rect(el), c = rect(to); return `translate(${a.left - c.left + (mid ? (a.width - c.width) / 2 : 0) - dx}px, ${a.top - c.top + (mid ? (a.height - c.height) / 2 : 0) - dy}px)`; };
    const icon = part(p, "icon"), title = part(p, "title"), text = p.querySelector(".fmodal__text"), fromIcon = delta(part(b, "icon"), icon), fromTitle = delta(part(b, "title"), title), fromCross = delta(part(b, "plus"), cross, true);
    const bt = rect(part(b, "title")), mt = rect(title);
    if (Math.round(bt.height) !== Math.round(mt.height)) {
      const pr = rect(p), ghost = part(b, "title").cloneNode(true);
      ghost.removeAttribute("data-morph"); ghost.setAttribute("aria-hidden", "true"); ghost.className = "fmodal__title fmodal__ghost";
      Object.assign(ghost.style, { visibility: "visible", position: "absolute", margin: "0", left: `${mt.left - pr.left}px`, top: `${mt.top - pr.top}px`, width: `${bt.width}px`, maxWidth: "none", pointerEvents: "none" });
      p.append(ghost); ghosts.push(ghost);
      anims.push(ghost.animate([{ transform: fromTitle, opacity: 1 }, { opacity: 0, offset: 0.5 }, { transform: "none", opacity: 0 }], opts), title.animate([{ opacity: 0 }, { opacity: 0, offset: 0.2 }, { opacity: 1, offset: 0.6 }, { opacity: 1 }], opts));
    }
    const tint = getComputedStyle(b).backgroundColor;
    if (tint && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(tint)) anims.push(shell.querySelector(".fmodal__ground").animate([{ boxShadow: `inset 0 0 0 100vmax ${tint}` }, { boxShadow: "inset 0 0 0 100vmax transparent" }], opts));
    anims.push(
      cross.parentElement.animate([{ color: getComputedStyle(part(b, "plus")).color }, { color: getComputedStyle(cross.parentElement).color }], opts),
      shell.animate([{ transform: `translate(${dx}px, ${dy}px)`, clipPath: `inset(0px ${Math.max(0, cw)}px ${Math.max(0, ch)}px 0px)` }, { transform: "none", clipPath: "inset(0px 0px 0px 0px)" }], opts),
      icon.animate([{ transform: fromIcon }, { transform: "none" }], opts), title.animate([{ transform: fromTitle }, { transform: "none" }], opts),
      nav.animate([{ transform: `translateY(${nav.offsetHeight - Math.max(0, ch)}px)` }, { transform: "none" }], opts),
      cross.animate([{ transform: fromCross + " rotate(0deg)" }, { transform: "rotate(45deg)" }], opts),
      dialog.querySelector(".fmodal__dim").animate([{ opacity: 0 }, { opacity: 1 }], opts),
      ...(reverse ? [text.animate([{ opacity: 0 }, { opacity: 1, offset: 0.6 }, { opacity: 1 }], opts)] : byLines(text, t, t.move * 0.45))
    );
    return Promise.all(anims.map((a) => a.finished)).then(() => anims);
  }

  async function open(i) {
    if (busy || dialog.open) return; busy = true; wantShut = false; show(i);
    const sb = pageBox ? pageBox.offsetWidth - pageBox.clientWidth : innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.setProperty("--sbw", `${Math.max(0, sb)}px`); document.documentElement.dataset.modal = ""; dialog.showModal(); hold(i, true);
    settle(await morph(i, false)); unwrap(panels[i].querySelector(".fmodal__text")); busy = false; if (wantShut) shut();
  }
  async function shut() {
    if (!dialog.open) return; if (busy) { wantShut = true; return; } busy = true; wantShut = false;
    const anims = await morph(at, true); tidy(); dialog.close(); settle(anims); busy = false;
  }
  async function step(j) {
    if (busy || j === at) return; busy = true;
    const t = T(), i = at, dir = (j - i + panels.length) % panels.length === 1 ? 1 : -1;
    unfade(); fade(i, false, t); fade(j, true, t);
    const out = panels[i].querySelector(".fmodal__body").animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${-24 * dir}px)` }], { duration: t.out * 0.5, easing: t.ease, fill: "both" });
    await out.finished; show(j); out.cancel();
    const text = panels[j].querySelector(".fmodal__text"), into = panels[j].querySelector(".fmodal__body").animate([{ opacity: 0, transform: `translateX(${24 * dir}px)` }, { opacity: 1, transform: "none" }], { duration: t.out, easing: t.easeOut });
    const lines = byLines(text, t, t.out * 0.4); await Promise.all([into, ...lines].map((a) => a.finished));
    lines.forEach((a) => a.cancel()); unwrap(text); busy = false; if (wantShut) shut();
  }

  dialog.addEventListener("close", () => { tidy(); delete dialog.dataset.morphing; focusFrom(blocks[at]); busy = wantShut = false; });
  blocks.forEach((b, i) => b.addEventListener("click", () => open(i)));
  close.addEventListener("click", shut);
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); shut(); });
  dialog.querySelector(".fmodal__dim").addEventListener("click", shut);
  dialog.addEventListener("click", (e) => { const g = e.target.closest("[data-fact-go]"); if (g) step(+g.dataset.factGo); });
}
