// Home facts blocks morphing into/out of a shared <dialog> with line-by-line text reveal.
import { $, $$, cssMs, focusFrom } from "./dom.js";
import { box as pageBox } from "./scroller.js";

function readTiming() {
  const cs = getComputedStyle(document.documentElement);
  return {
    move: cssMs("--t-move", 450),
    out: cssMs("--t-out", 300),
    step: cssMs("--t-step", 120),
    ease: cs.getPropertyValue("--ease-move").trim() || "ease",
    easeOut: cs.getPropertyValue("--ease-out").trim() || "ease-out"
  };
}

const rectOf = (el) => el.getBoundingClientRect();

function unwrapWords(root) {
  for (const span of $$(".fmodal__word", root)) {
    span.replaceWith(span.textContent);
  }
  root.normalize();
}

function revealByLines(root, timing, delayMs) {
  unwrapWords(root);
  const words = [];

  const splitTextNodes = (el) => {
    for (const node of [...el.childNodes]) {
      if (node.nodeType === 1) {
        splitTextNodes(node);
        continue;
      }
      if (node.nodeType !== 3 || !node.data.trim()) continue;
      const frag = document.createDocumentFragment();
      for (const token of node.data.split(/([ \t\n]+)/)) {
        if (!token) continue;
        if (/^[ \t\n]+$/.test(token)) {
          frag.append(token);
        } else {
          const span = document.createElement("span");
          span.className = "fmodal__word";
          span.textContent = token;
          frag.append(span);
          words.push(span);
        }
      }
      node.replaceWith(frag);
    }
  };

  splitTextNodes(root);
  if (!timing.out || !words.length) return [];

  // Batch layout reads before creating WAAPI animations.
  const wordTops = words.map((w) => Math.round(w.offsetTop));
  const uniqueLines = [...new Set(wordTops)].sort((a, b) => a - b);
  const lineIndex = new Map(uniqueLines.map((top, idx) => [top, idx]));

  return words.map((word, idx) =>
    word.animate(
      [
        { opacity: 0, transform: "translateY(12px)" },
        { opacity: 1, transform: "none" }
      ],
      {
        duration: timing.out * 1.4,
        easing: timing.easeOut,
        delay: delayMs + lineIndex.get(wordTops[idx]) * timing.step * 0.6,
        fill: "backwards"
      }
    )
  );
}

const waitFinished = (anims) => Promise.allSettled(anims.map((a) => a.finished));

export function initFacts() {
  const dialog = $("[data-facts-modal]");
  if (!dialog?.showModal) return;

  const blocks = $$("[data-fact]");
  const panels = $$("[data-fact-panel]", dialog);
  const shell = $(".fmodal__box", dialog);
  const closeBtn = $("[data-fact-close]", dialog);
  const cross = $('[data-morph="plus"]', closeBtn);
  const nav = $(".fmodal__nav", dialog);
  const stepBtns = $$("[data-fact-go]", nav);
  const shorts = JSON.parse(nav.dataset.shorts || "[]");
  const morphPart = (root, name) => $(`[data-morph="${name}"]`, root);

  let activeIdx = -1;
  let busy = false;
  let pendingClose = false;
  let activeFades = [];
  let ghosts = [];

  const selectPanel = (idx) => {
    panels.forEach((panel, j) => {
      panel.toggleAttribute("data-off", j !== idx);
      panel.inert = j !== idx;
    });
    activeIdx = idx;
    dialog.setAttribute("aria-labelledby", `fact-${idx}-title`);
    const neighbours = [(idx + panels.length - 1) % panels.length, (idx + 1) % panels.length];
    neighbours.forEach((targetIdx, slot) => {
      stepBtns[slot].dataset.factGo = String(targetIdx);
      $("[data-step-label]", stepBtns[slot]).textContent = shorts[targetIdx] || "";
    });
  };

  const blockParts = (idx) => ["icon", "title", "plus"].map((name) => morphPart(blocks[idx], name));
  const setPartsHidden = (idx, hidden) => {
    for (const el of blockParts(idx)) el.style.visibility = hidden ? "hidden" : "";
  };
  const cancelFades = () => {
    const prev = activeFades;
    activeFades = [];
    for (const anim of prev) anim.cancel();
  };
  const fadeBlock = (idx, hide, timing) => {
    if (!hide) setPartsHidden(idx, false);
    for (const el of blockParts(idx)) {
      const anim = el.animate([{ opacity: hide ? 1 : 0 }, { opacity: hide ? 0 : 1 }], {
        duration: hide ? timing.out * 0.5 : timing.out,
        easing: hide ? timing.ease : timing.easeOut
      });
      activeFades.push(anim);
      anim.finished.then(
        () => {
          const pos = activeFades.indexOf(anim);
          if (pos >= 0) {
            if (hide) el.style.visibility = "hidden";
            activeFades.splice(pos, 1);
          }
        },
        () => {}
      );
    }
  };

  const settleMorph = (anims) => {
    for (const anim of anims) anim.cancel();
    for (const ghost of ghosts) ghost.remove();
    ghosts = [];
    delete dialog.dataset.morphing;
  };

  const cleanupModal = () => {
    cancelFades();
    for (let i = 0; i < blocks.length; i++) setPartsHidden(i, false);
    delete document.documentElement.dataset.modal;
  };

  async function runMorph(idx, reverse) {
    const timing = readTiming();
    const block = blocks[idx];
    const panel = panels[idx];
    const blockRect = rectOf(block);
    const modalRect = rectOf(shell);
    const dx = blockRect.left - modalRect.left;
    const dy = blockRect.top - modalRect.top;
    const clipRight = Math.max(0, modalRect.width - blockRect.width);
    const clipBottom = Math.max(0, modalRect.height - blockRect.height);

    const opts = {
      duration: timing.move,
      easing: reverse ? timing.ease : timing.easeOut,
      fill: "both",
      direction: reverse ? "reverse" : "normal"
    };
    const anims = [];
    dialog.dataset.morphing = "";

    const deltaTransform = (fromEl, toEl, center = false) => {
      const a = rectOf(fromEl);
      const b = rectOf(toEl);
      const tx = a.left - b.left + (center ? (a.width - b.width) / 2 : 0) - dx;
      const ty = a.top - b.top + (center ? (a.height - b.height) / 2 : 0) - dy;
      return `translate(${tx}px, ${ty}px)`;
    };

    const panelIcon = morphPart(panel, "icon");
    const panelTitle = morphPart(panel, "title");
    const panelText = $(".fmodal__text", panel);
    const fromIcon = deltaTransform(morphPart(block, "icon"), panelIcon);
    const fromTitle = deltaTransform(morphPart(block, "title"), panelTitle);
    const fromCross = deltaTransform(morphPart(block, "plus"), cross, true);

    const blockTitleRect = rectOf(morphPart(block, "title"));
    const panelTitleRect = rectOf(panelTitle);
    if (Math.round(blockTitleRect.height) !== Math.round(panelTitleRect.height)) {
      const panelRect = rectOf(panel);
      const ghost = morphPart(block, "title").cloneNode(true);
      ghost.removeAttribute("data-morph");
      ghost.setAttribute("aria-hidden", "true");
      ghost.className = "fmodal__title fmodal__ghost";
      Object.assign(ghost.style, {
        visibility: "visible",
        position: "absolute",
        margin: "0",
        left: `${panelTitleRect.left - panelRect.left}px`,
        top: `${panelTitleRect.top - panelRect.top}px`,
        width: `${blockTitleRect.width}px`,
        maxWidth: "none",
        pointerEvents: "none"
      });
      panel.append(ghost);
      ghosts.push(ghost);
      anims.push(
        ghost.animate([{ transform: fromTitle, opacity: 1 }, { opacity: 0, offset: 0.5 }, { transform: "none", opacity: 0 }], opts),
        panelTitle.animate([{ opacity: 0 }, { opacity: 0, offset: 0.2 }, { opacity: 1, offset: 0.6 }, { opacity: 1 }], opts)
      );
    }

    const tint = getComputedStyle(block).backgroundColor;
    if (tint && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(tint)) {
      anims.push(
        $(".fmodal__ground", shell).animate(
          [{ boxShadow: `inset 0 0 0 100vmax ${tint}` }, { boxShadow: "inset 0 0 0 100vmax transparent" }],
          opts
        )
      );
    }

    anims.push(
      cross.parentElement.animate(
        [{ color: getComputedStyle(morphPart(block, "plus")).color }, { color: getComputedStyle(cross.parentElement).color }],
        opts
      ),
      shell.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, clipPath: `inset(0px ${clipRight}px ${clipBottom}px 0px)` },
          { transform: "none", clipPath: "inset(0px 0px 0px 0px)" }
        ],
        opts
      ),
      panelIcon.animate([{ transform: fromIcon }, { transform: "none" }], opts),
      panelTitle.animate([{ transform: fromTitle }, { transform: "none" }], opts),
      nav.animate([{ transform: `translateY(${nav.offsetHeight - clipBottom}px)` }, { transform: "none" }], opts),
      cross.animate([{ transform: `${fromCross} rotate(0deg)` }, { transform: "rotate(45deg)" }], opts),
      $(".fmodal__dim", dialog).animate([{ opacity: 0 }, { opacity: 1 }], opts),
      ...(reverse
        ? [panelText.animate([{ opacity: 0 }, { opacity: 1, offset: 0.6 }, { opacity: 1 }], opts)]
        : revealByLines(panelText, timing, timing.move * 0.45))
    );

    await waitFinished(anims);
    return anims;
  }

  async function openModal(idx) {
    if (busy || dialog.open) return;
    busy = true;
    pendingClose = false;
    selectPanel(idx);
    const scrollbarW = pageBox
      ? pageBox.offsetWidth - pageBox.clientWidth
      : innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.setProperty("--sbw", `${Math.max(0, scrollbarW)}px`);
    document.documentElement.dataset.modal = "";
    dialog.showModal();
    setPartsHidden(idx, true);

    try {
      const anims = await runMorph(idx, false);
      settleMorph(anims);
    } finally {
      unwrapWords($(".fmodal__text", panels[idx]));
      busy = false;
    }
    if (pendingClose) closeModal();
  }

  async function closeModal() {
    if (!dialog.open) return;
    if (busy) {
      pendingClose = true;
      return;
    }
    busy = true;
    pendingClose = false;
    let anims = [];
    try {
      anims = await runMorph(activeIdx, true);
    } finally {
      cleanupModal();
      if (dialog.open) dialog.close();
      settleMorph(anims);
      busy = false;
    }
  }

  async function stepTo(targetIdx) {
    if (busy || targetIdx === activeIdx) return;
    busy = true;
    const timing = readTiming();
    const fromIdx = activeIdx;
    const dir = (targetIdx - fromIdx + panels.length) % panels.length === 1 ? 1 : -1;
    const nextText = $(".fmodal__text", panels[targetIdx]);

    try {
      cancelFades();
      fadeBlock(fromIdx, false, timing);
      fadeBlock(targetIdx, true, timing);

      const leaveAnim = $(".fmodal__body", panels[fromIdx]).animate(
        [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${-24 * dir}px)` }],
        { duration: timing.out * 0.5, easing: timing.ease, fill: "both" }
      );
      await waitFinished([leaveAnim]);
      selectPanel(targetIdx);
      leaveAnim.cancel();

      const enterAnim = $(".fmodal__body", panels[targetIdx]).animate(
        [{ opacity: 0, transform: `translateX(${24 * dir}px)` }, { opacity: 1, transform: "none" }],
        { duration: timing.out, easing: timing.easeOut }
      );
      const lineAnims = revealByLines(nextText, timing, timing.out * 0.4);
      await waitFinished([enterAnim, ...lineAnims]);
      for (const a of lineAnims) a.cancel();
    } finally {
      unwrapWords(nextText);
      busy = false;
    }
    if (pendingClose) closeModal();
  }

  dialog.addEventListener("close", () => {
    cleanupModal();
    delete dialog.dataset.morphing;
    if (blocks[activeIdx]) focusFrom(blocks[activeIdx]);
    busy = false;
    pendingClose = false;
  });

  blocks.forEach((block, idx) => block.addEventListener("click", () => openModal(idx)));
  closeBtn.addEventListener("click", closeModal);
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeModal();
  });
  $(".fmodal__dim", dialog).addEventListener("click", closeModal);
  dialog.addEventListener("click", (e) => {
    const goBtn = e.target.closest("[data-fact-go]");
    if (goBtn) stepTo(Number(goBtn.dataset.factGo));
  });
}
