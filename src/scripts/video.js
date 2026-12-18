// Hero background video playback: only while visible, never under reduced motion or Save-Data.
import { $$, onReducedMotion, reducedMotion } from "./dom.js";

export function initHeroVideo() {
  for (const video of $$("[data-hero-video]")) {
    let inView = false;
    const sync = () => {
      if (inView && !reducedMotion() && !navigator.connection?.saveData) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    };
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }).observe(video);
    onReducedMotion(sync);
  }
}
