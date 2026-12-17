// Hero entrance timeline (GSAP SplitText + CustomEase) driven by design/intro.json.
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { CustomEase } from "gsap/CustomEase";
import INTRO from "../../design/intro.json";

gsap.registerPlugin(SplitText, CustomEase);

export async function initHero() {
  const root = document.documentElement, hero = document.querySelector("[data-hero]");
  if (!hero || !root.hasAttribute("data-intro")) return;
  const info = hero.querySelector(".hero__info"), title = hero.querySelector("[data-hero-title]"), dock = hero.querySelector(".hero__dock");
  const roastParts = [...hero.querySelectorAll(".hero__roast > [data-hero-part], .hero__dock > .hero__quotes")];
  const linkParts = [...hero.querySelectorAll(".hero__links > [data-hero-part]")];
  await document.fonts.ready.catch(() => {});

  const tops = (el) => {
    const rg = document.createRange(), top = title.getBoundingClientRect().top, out = [];
    rg.selectNodeContents(el);
    for (const r of rg.getClientRects()) if (r.height && !out.some((y) => Math.abs(y - (r.top - top)) < 1)) out.push(r.top - top);
    return out.sort((a, b) => a - b);
  };
  let tl = null, split = null, n = 0;
  const SKIP = ["pointerdown", "keydown", "wheel", "touchstart"];
  const off = () => SKIP.forEach((e) => removeEventListener(e, skip, true));
  const skip = () => { tl?.progress(1); off(); };
  const unsplit = () => { split?.revert(); split = null; title.style.height = ""; };

  function play(cfg = INTRO) {
    tl?.kill(); unsplit(); off();
    const wide = info.querySelector(".col").getBoundingClientRect().width >= 58 * parseFloat(getComputedStyle(root).fontSize);
    const block = wide ? info : dock, was = tops(title), h = title.getBoundingClientRect().height;
    split = SplitText.create(title, { type: "lines", linesClass: "hero__line", reduceWhiteSpace: false });
    if (split.lines.length === was.length) {
      split.lines.forEach((l, k) => { const d = was[k] - (tops(l)[0] ?? was[k]); if (Math.abs(d) > 0.1) l.style.marginTop = `${d}px`; });
      if (Math.abs(title.getBoundingClientRect().height - h) > 0.1) title.style.height = `${h}px`;
    }
    const parts = [block, ...split.lines, ...roastParts, ...linkParts];
    const from = (g) => ({ y: g.lift, opacity: 0, duration: g.duration, stagger: g.stagger || 0, ease: CustomEase.create(`qq-intro-${++n}`, g.curve.join(", ")), force3D: true });
    gsap.set(parts, { willChange: "transform, opacity", force3D: true });
    hero.dataset.entering = "";
    tl = gsap.timeline().from(block, from(cfg.block), cfg.block.at).from(split.lines, from(cfg.title), cfg.title.at).from(roastParts, from(cfg.roast), cfg.roast.at).from(linkParts, from(cfg.links), cfg.links.at);
    SKIP.forEach((e) => addEventListener(e, skip, { capture: true, passive: true, once: true }));
    tl.eventCallback("onComplete", () => { unsplit(); gsap.set(parts.filter((p) => p.isConnected), { clearProps: "transform,opacity,willChange" }); delete hero.dataset.entering; off(); });
    return (window.qqHero = tl);
  }
  play(); root.removeAttribute("data-intro"); window.qqIntro = { settings: INTRO, play };
}
