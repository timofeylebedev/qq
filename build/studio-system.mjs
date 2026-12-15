// The rest of QQ's system for the studio's Tokens page (site-kit studio, round 3: `studio.system` in the adapter):
// where each value lives and the path of it there, so the page can draw it, play it and change it as a prototype op
// (checked by build/tokens.mjs on a copy, written to its file only by «Make it real»). Read-only here: nothing is
// written. files.json(path) / files.text(path) read the site's files (the prototype's copy while one is checked).
//
//   system.json   faces, weights, layers, radii, ratios, strokes      (build/tokens.mjs SYSTEM: their prefixes)
//   motion.json   easings, durations                                   (build/tokens.mjs MOTION)
//   scale.json    the layout steps S, M, L, max                        (`@container col (--M)`: build/plugins.js)
//   media.css     the page's conditions (@custom-media): shown and forced in the studio's frames, not edited here
//   intro.json    the hero's entrance, played by the home page's own qqIntro.play(settings)
//   digits.json   the countdown's digits: the numbers of the drawing and the opacities of the unlit segments
//   colors.json   the fades: each place's curve (its colour, stops and reach as they are)
//   the styles    the focus rings (inset shadows), shown as they are
import { SYSTEM, MOTION } from "./tokens.mjs";

const KIND = { faces: "face", weights: "weight", layers: "layer", radii: "radius", ratios: "ratio", strokes: "stroke", easings: "easing", durations: "duration" };
const title = (s) => s[0].toUpperCase() + s.slice(1);
const entries = (o) => Object.entries(o || {}).filter(([k]) => !k.startsWith("$"));
// the rules that draw a focus ring as an inset shadow (a ring inside the box: Tim, round 6)
const RING_FILES = ["src/styles/components/forms.css", "src/styles/components/menu.css", "src/styles/pages/shop.css", "src/styles/sections/home.css"];

export function studioSystem(files) {
  const groups = [];
  for (const [file, list] of [["design/system.json", SYSTEM], ["design/motion.json", MOTION]]) {
    const data = files.json(file) || {};
    for (const [g, prefix, note] of list) {
      groups.push({ id: g, title: title(g), kind: KIND[g], file, note,
        tokens: entries(data[g]).map(([k, t]) => ({ name: t.css || prefix + k, value: t.value, use: t.use, path: [g, k, "value"] })) });
    }
  }

  const sc = files.json("design/scale.json") || {};
  groups.push({ id: "steps", title: "Layout steps", kind: "step", file: "design/scale.json", note: "container queries on the column (`@container col (--M)`)",
    tokens: entries(sc.steps).map(([k, v]) => ({ name: "--" + k, value: v, path: ["steps", k], use: k === "max" ? "the column at its most" : `the column's ${k} step` })) });

  const media = files.text("src/styles/base/media.css") || "";
  groups.push({ id: "conditions", title: "Conditions", kind: "condition", note: "src/styles/base/media.css: forced in the frames here, changed in the file",
    tokens: [...media.matchAll(/@custom-media\s+(--[\w-]+)\s+([^;]+);/g)].map((m) => ({ name: m[1], value: m[2].trim() })) });

  const intro = files.json("design/intro.json");
  if (intro) groups.push({ id: "intro", title: "The hero's entrance", kind: "number", file: "design/intro.json", note: "seconds from the start; lift in px; the curve of each part", play: { page: "", call: "qqIntro.play" },
    tokens: entries(intro).flatMap(([part, o]) => entries(o).map(([k, v]) => ({ name: `${part}.${k}`, value: Array.isArray(v) ? v.join(", ") : v, path: [part, k], use: part }))) });

  const digits = files.json("design/digits.json")?.settings;
  if (digits) {
    const nums = entries(digits).filter(([, v]) => typeof v === "number");
    const opacity = (k) => /^trace/.test(k);
    groups.push({ id: "digits", title: "The countdown's digits", kind: "number", file: "design/digits.json", note: "QQ Digits: build/digits.mjs draws them (units of 1000 to the em; fade in ms)",
      tokens: nums.filter(([k]) => !opacity(k)).map(([k, v]) => ({ name: "digits." + k, value: v, path: ["settings", k] })) });
    groups.push({ id: "opacities", title: "Opacities", kind: "opacity", file: "design/digits.json", note: "the unlit segments of the countdown",
      tokens: nums.filter(([k]) => opacity(k)).map(([k, v]) => ({ name: "digits." + k, value: v, path: ["settings", k], use: k === "traceDark" ? "on black" : "on paper" })) });
  }

  const fades = files.json("design/colors.json")?.fades;
  if (fades) groups.push({ id: "fades", title: "Fades", kind: "fade", file: "design/colors.json", note: "one per place, eased; the curve as the fade tuner set it",
    tokens: entries(fades).map(([k, f]) => {
      const colours = [].concat(f.color);
      const vars = Object.fromEntries(colours.map((c) => [colours.length > 1 ? `--fade-${k}-${c}` : `--fade-${k}`, c]));
      return { name: "fade." + k, css: Object.keys(vars).join(" "), value: (f.curve || []).join(", "), path: ["fades", k, "curve"], use: f.use, extra: { color: colours[0], stops: f.stops, reach: f.reach, vars } };
    }) });

  const rings = [];
  for (const file of RING_FILES) {
    const css = files.text(file) || "";
    for (const m of css.matchAll(/([^{}]*focus[^{}]*)\{[^}]*?box-shadow:\s*(inset 0 0 0 [^;}]+)/g)) rings.push({ name: m[1].trim().replace(/\s+/g, " "), value: m[2].trim(), use: file.replace("src/styles/", "") });
  }
  if (rings.length) groups.push({ id: "rings", title: "Focus rings", kind: "shadow", note: "inset shadows, in the styles (after a key only: scripts/focus.js)", tokens: rings });
  return groups;
}
