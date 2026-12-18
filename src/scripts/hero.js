// Hero entrance timeline (GSAP SplitText + CustomEase) driven by design/intro.json.
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { CustomEase } from "gsap/CustomEase";
import INTRO from "../../design/intro.json";
import { $, $$ } from "./dom.js";

gsap.registerPlugin(SplitText, CustomEase);

const SKIP_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"];

export async function initHero() {
  const root = document.documentElement;
  const hero = $("[data-hero]");
  if (!hero || !root.hasAttribute("data-intro")) return;

  const info = $(".hero__info", hero);
  const title = $("[data-hero-title]", hero);
  const dock = $(".hero__dock", hero);
  if (!info || !title || !dock) {
    root.removeAttribute("data-intro");
    return;
  }

  const roastParts = $$(".hero__roast > [data-hero-part], .hero__dock > .hero__quotes", hero);
  const linkParts = $$(".hero__links > [data-hero-part]", hero);
  const startedAt = performance.now();

  await document.fonts.ready.catch(() => {});

  const lineTops = (el) => {
    const range = document.createRange();
    const baseTop = title.getBoundingClientRect().top;
    const tops = [];
    range.selectNodeContents(el);
    for (const rect of range.getClientRects()) {
      if (rect.height && !tops.some((y) => Math.abs(y - (rect.top - baseTop)) < 1)) {
        tops.push(rect.top - baseTop);
      }
    }
    return tops.sort((a, b) => a - b);
  };

  let timeline = null;
  let split = null;
  let skipController = null;

  const detachSkip = () => {
    skipController?.abort();
    skipController = null;
  };
  const skipIntro = () => {
    timeline?.progress(1);
    detachSkip();
  };
  const revertSplit = () => {
    split?.revert();
    split = null;
    title.style.height = "";
  };

  function play(cfg = INTRO) {
    timeline?.kill();
    revertSplit();
    detachSkip();

    const col = $(".col", info);
    const colWidth = col ? col.getBoundingClientRect().width : info.getBoundingClientRect().width;
    const isWide = colWidth >= 58 * parseFloat(getComputedStyle(root).fontSize);
    const block = isWide ? info : dock;

    const beforeTops = lineTops(title);
    const beforeHeight = title.getBoundingClientRect().height;
    split = SplitText.create(title, { type: "lines", linesClass: "hero__line", reduceWhiteSpace: false });
    if (split.lines.length === beforeTops.length) {
      split.lines.forEach((lineEl, idx) => {
        const diff = beforeTops[idx] - (lineTops(lineEl)[0] ?? beforeTops[idx]);
        if (Math.abs(diff) > 0.1) lineEl.style.marginTop = `${diff}px`;
      });
      if (Math.abs(title.getBoundingClientRect().height - beforeHeight) > 0.1) {
        title.style.height = `${beforeHeight}px`;
      }
    }

    const parts = [block, ...split.lines, ...roastParts, ...linkParts];
    const fromSpec = (slotName, group) => ({
      y: group.lift,
      opacity: 0,
      duration: group.duration,
      stagger: group.stagger || 0,
      ease: CustomEase.create(`qq-intro-${slotName}`, group.curve.join(", ")),
      force3D: true
    });

    gsap.set(parts, { willChange: "transform, opacity", force3D: true });
    hero.dataset.entering = "";
    timeline = gsap
      .timeline()
      .from(block, fromSpec("block", cfg.block), cfg.block.at)
      .from(split.lines, fromSpec("title", cfg.title), cfg.title.at)
      .from(roastParts, fromSpec("roast", cfg.roast), cfg.roast.at)
      .from(linkParts, fromSpec("links", cfg.links), cfg.links.at);

    skipController = new AbortController();
    for (const evt of SKIP_EVENTS) {
      addEventListener(evt, skipIntro, { capture: true, passive: true, once: true, signal: skipController.signal });
    }

    timeline.eventCallback("onComplete", () => {
      revertSplit();
      gsap.set(
        parts.filter((el) => el.isConnected),
        { clearProps: "transform,opacity,willChange" }
      );
      delete hero.dataset.entering;
      detachSkip();
    });

    return (window.qqHero = timeline);
  }

  // Avoid flashing opacity back to 0 if fonts loaded after the CSS 3s failsafe already revealed the hero.
  if (performance.now() - startedAt < 2800) play();
  root.removeAttribute("data-intro");
  window.qqIntro = { settings: INTRO, play };
}
