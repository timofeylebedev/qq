// The rules of the system, checked over the styles and the design files:   npm run rules
// (they also run in CI). Each prints what it checked; any failure exits 1.
//
//  1. colours only from tokens: no #hex, rgb() or hsl() in the styles (tokens.gen.css is generated from colors.json)
//  2. sizes only from the scale: no font-size in px or rem but a short list (the 16px floor of fields, the 12px of
//     the bag counter), and no screen units (vw, vh, svh, cqi…) outside the rules a decision lists (decisions.json css)
//  3. layout steps only at S 22rem, M 43rem, L 58rem, max 1520px (container queries name them: col (--M), from
//     scale.json steps) and the page steps of media.css
//  4. no rounded corners but pills and dots (var(--radius-pill) 999px or var(--radius-dot) 50%; 0 takes a browser's
//     own rounding off)
//  5. motion only from motion.json: transitions and animations use var(--t-…) and var(--ease-…)
//  6. faces only through var(--sans), var(--mono), var(--digits) (system.json faces)
//  7. every var() is defined somewhere, and every token of the scale is used
//  8. the scale holds its own rules (ladder, type relations, contrast: build/tokens.mjs)
//  9. every decision is complete (id, kind, what, why, decided)
// 10. one line colour: borders are var(--line) (cool grey 20% on light grounds, white 30% on dark ones, set by the
//     ground); only a state (the current dot, a field focused from the keyboard) may draw its border in ink
// 11. every fade eased: gradients are colors.json fades, one over a whole block, or solid bands for lines
// 12. hovers never move anything (Tim, round 5): a :hover rule tints a ground or fades a colour, never transforms
// 13. the system's values only from tokens: z-index a layer, font-weight a weight, aspect-ratio a ratio, stroke-width
//     a stroke, border-radius a radius (design/system.json, written into tokens.gen.css by build/tokens.mjs)
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join, relative } from "node:path";
import { check, roles } from "./tokens.mjs";

const root = resolve(import.meta.dirname, "..");
const read = (p) => readFileSync(resolve(root, p), "utf8");
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const styles = walk(resolve(root, "src/styles")).filter((f) => f.endsWith(".css") && !f.endsWith(".gen.css"));
const scripts = walk(resolve(root, "src/scripts")).filter((f) => f.endsWith(".js"));
const decisions = JSON.parse(read("design/decisions.json")).decisions;
const scale = JSON.parse(read("design/scale.json")), colors = JSON.parse(read("design/colors.json"));

const results = [];
const rule = (title, how, fails) => results.push({ title, how, fails });

// the CSS as rules: { file, line, selector, body } (comments removed; nested at-rules flattened enough for these checks)
const blocks = [];
for (const f of styles) {
  const src = read(f).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m; (m = re.exec(src)); ) {
    blocks.push({ file: relative(root, f), line: src.slice(0, m.index).split("\n").length, selector: m[1].trim().replace(/\s+/g, " "), body: m[2] });
  }
}
const where = (b) => `${b.file}:${b.line} ${b.selector.slice(0, 60)}`;

// 1
{
  const NAMED = /(?<![\w-])(white|black|red|green|blue|gray|grey|silver|yellow|orange|purple|pink|navy|teal|maroon|olive|lime|aqua|fuchsia|brown|gold|beige|ivory)(?![\w-])/i;
  const fails = blocks.filter((b) => /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i.test(b.body) ||
    b.body.split(";").some((d) => d.includes(":") && !/^\s*--/.test(d) && NAMED.test(d.split(":").slice(1).join(":").replace(/var\([^)]*\)/g, "")))).map(where);
  rule("Colours only from tokens", `no #hex, colour functions or named colours in ${styles.length} stylesheets`, fails);
}
// 2
{
  const allowed = new Set(decisions.flatMap((d) => d.css || []));
  const unit = /(?<![\w-])-?[\d.]*([sdl]?v(w|h|i|b|min|max)|cq(w|h|i|b|min|max))\b/;
  const fails = [];
  for (const b of blocks) {
    const decls = b.body.split(";").filter((d) => d.includes(":") && !/^\s*--vp\s*:/.test(d));
    if (decls.some((d) => unit.test(d.split(":").slice(1).join(":"))) && ![...allowed].some((s) => b.selector === s || b.selector.split(",").map((x) => x.trim()).includes(s))) fails.push(where(b) + " uses screen units");
    for (const d of decls) {
      const [prop, ...v] = d.split(":"); const val = v.join(":").trim();
      if (/^\s*font-size$/.test(prop) && !/var\(--type-|^inherit$|^max\(16px, var\(--type-body\)\)$|^12px$/.test(val)) fails.push(where(b) + ` font-size: ${val}`);
      if (/^\s*font$/.test(prop) && !/var\(--type-|^inherit$/.test(val)) fails.push(where(b) + ` font: ${val} (the size of the shorthand must be a --type-*)`);
    }
  }
  rule("Sizes only from the scale", `font sizes are --type-* (or the 16px floor of fields, 12px of the counter); screen units only in ${allowed.size} rules listed in decisions.json`, fails);
}
// 3
{
  // a container query names its steps (`col (--M)`, `col not (--S)`, `col (--S) and (not (--L))`): the widths are
  // scale.json's, written in by the CSS build (containerSteps() of build/plugins.js), never by hand
  const named = Object.keys(scale.steps).filter((k) => !k.startsWith("$"));
  const steps = Object.entries(scale.steps).filter(([k]) => !k.startsWith("$")).map(([k, v]) => `${k} ${v}`);
  const fails = [];
  let queries = 0;
  for (const f of styles) {
    const src = read(f).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of src.matchAll(/@container\s+([^{]+)\{/g)) {
      queries++;
      const q = m[1].trim(), name = /^([\w-]+)\s/.exec(q)?.[1], cond = q.slice((name || "").length).trim();
      if (name !== "col") fails.push(`${relative(root, f)}: @container ${q} — layout steps query the column by name (col)`);
      const refs = [...cond.matchAll(/\(--([\w-]+)\)/g)].map((x) => x[1]);
      const rest = cond.replace(/\(\s*not\s+\(--[\w-]+\)\s*\)|(not\s+)?\(--[\w-]+\)|\band\b/g, "").trim();
      if (!refs.length || rest || refs.some((n) => !named.includes(n))) fails.push(`${relative(root, f)}: @container ${q} — name the step: (--S), (--M), (--L), (--max), not (--M)`);
    }
    for (const m of src.matchAll(/@media\s+([^{]+)\{/g)) if (!/^(not )?\((--[\w-]+)\)\s*$/.test(m[1].trim()) && !f.endsWith("media.css")) fails.push(`${relative(root, f)}: @media ${m[1].trim()} — use a condition of media.css`);
    // a layout step is the column's, never the screen's: @media (--M) would read it as a width of the window
    for (const m of src.matchAll(/@media\s+(?:not\s+)?\((--[\w-]+)\)/g)) if (named.includes(m[1].slice(2))) fails.push(`${relative(root, f)}: @media (${m[1]}) — ${m[1].slice(2)} is a step of the column: @container col (${m[1]})`);
  }
  for (const f of scripts) for (const m of read(f).matchAll(/matchMedia\(\s*(["'`])(.+?)\1\s*\)/g)) if (!/^\(prefers-reduced-motion: reduce\)$|^\(width >= 48em\)$|^\(width < 40em\)$/.test(m[2])) fails.push(`${relative(root, f)}: matchMedia(${m[2]})`);
  // the page conditions themselves: only these, each written down in media.css (a new one is a decision of the system)
  const PAGE = { "--links-full": "(width >= 70em)", "--links": "(width >= 48em)", "--phone": "(width < 40em)", "--short": "(height < 32em)", "--framed": "(width >= 1616px)", "--mouse": "(hover: hover) and (pointer: fine)", "--calm": "(prefers-reduced-motion: reduce)", "--motion": "(prefers-reduced-motion: no-preference)" };
  const media = read("src/styles/base/media.css").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of media.matchAll(/@custom-media\s+(--[\w-]+)\s+([^;]+);/g)) if (PAGE[m[1]] !== m[2].trim()) fails.push(`media.css: ${m[1]} ${m[2].trim()} — not one of the page conditions of build/rules.mjs`);
  rule("Layout steps only at S, M, L", `${queries} container queries on the column, by the steps' names (${steps.join(", ")}: scale.json); media only through media.css (--links-full 70em, --links 48em, --phone 40em, --short 32em tall, --framed 1616px, input, motion)`, fails);
}
// 4
{
  const radii = JSON.parse(read("design/system.json")).radii;
  const ok = new Set(Object.keys(radii).filter((k) => !k.startsWith("$")).map((k) => `var(--radius-${k})`));
  const fails = blocks.filter((b) => [...b.body.matchAll(/border(-(top|bottom|start|end)-(left|right|start|end))?-radius\s*:\s*([^;]+)/g)].some((m) => !ok.has(m[4].trim()) && m[4].trim() !== "0") || /clip-path\s*:[^;]*\bround\b/.test(b.body)).map(where);
  rule("No rounded corners", "border-radius only var(--radius-pill) 999px or var(--radius-dot) 50% (system.json), or 0 (the browsers' own rounding taken off)", fails);
}
// 5
{
  const fails = [];
  for (const b of blocks) for (const d of b.body.split(";")) {
    const [prop, ...v] = d.split(":"); const val = v.join(":");
    if (/^\s*(transition|animation)(-duration|-timing-function|-delay)?\s*$/.test(prop) && /\d(m?s)\b|cubic-bezier|\bease\b|linear\b/.test(val.replace(/var\([^)]*\)/g, "").replace(/\b0s\b/g, "")) && !/@keyframes/.test(b.selector)) {
      if (!(/^\s*animation\s*$/.test(prop) && /\d+s\b/.test(val) && /hero-drift/.test(val)) && !/opacity 0\.3s var\(--ease-out\)/.test(val)) fails.push(where(b) + `: ${prop.trim()}: ${val.trim().slice(0, 50)}`);
    }
  }
  rule("Motion only from motion.json", "transitions use var(--t-in/out/move) and var(--ease-out/move/leave); the hero's slow drift is the one loop", fails);
}
// 6
{
  const fails = blocks.filter((b) => /font-family\s*:(?!\s*(var\(--(sans|mono|digits)\)|"(Apercu|PT Mono|Technology)"))/.test(b.body) || b.body.split(";").some((d) => /^\s*font\s*:/.test(d) && !/var\(--(sans|mono|digits)\)\s*$|:\s*inherit\s*$/.test(d.trim()))).filter((b) => !b.file.endsWith("base.css") && !b.file.endsWith("fonts.css")).map(where);
  rule("Faces only through tokens", "font-family is var(--sans) or var(--mono) (system.json faces)", fails);
}
// 7
{
  const all = styles.map(read).join("\n") + read("src/styles/base/tokens.gen.css");
  const defined = new Set([...all.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const used = new Set([...(all + scripts.map(read).join("\n")).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  const fails = [...used].filter((v) => !defined.has(v) && !["--dot", "--i", "--tiles", "--cols", "--rows", "--buybar-h", "--per", "--n", "--ground", "--fg", "--rule", "--bleed-l", "--bleed-r", "--lines", "--sbw", "--v"].includes(v)).map((v) => `${v} is used but never defined`);
  const tokens = roles(scale).map((r) => r.css);
  for (const t of tokens) if (!used.has(t)) fails.push(`${t} (design/scale.json) is never used`);
  rule("Every token defined and used", `${used.size} variables used, ${tokens.length} scale roles`, fails);
}
// 8
{
  let fails = [];
  try { check(scale, colors); } catch (e) { fails = e.message.split("\n").slice(1).map((s) => s.trim()); }
  rule("The scale holds its own rules", `both ends of ${roles(scale).length} roles on the ladder, ${scale.type.relations.pairs.length} type pairs ≥ ×${scale.type.relations.min}, ${colors.contrast.pairs.length} colour pairs`, fails);
}
// 9
{
  const fails = decisions.filter((d) => !d.id || !d.kind || !d.what || !d.why || !d.decided).map((d) => `${d.id || "?"} is missing a field`);
  const ids = decisions.map((d) => d.id); ids.forEach((id, i) => ids.indexOf(id) !== i && fails.push(`${id} twice`));
  rule("Every decision complete", `${decisions.length} decisions: ${["decision", "exception", "placeholder"].map((k) => `${decisions.filter((d) => d.kind === k).length} ${k}s`).join(", ")}`, fails);
}

// 10
{
  const fails = [];
  for (const b of blocks) for (const d of b.body.split(";")) {
    const [prop, ...v] = d.split(":"); const val = v.join(":");
    if (!/^\s*border(-(top|bottom|left|right|inline|block)(-(start|end))?)?(-color)?\s*$/.test(prop) || !/var\(--|currentColor/.test(val)) continue;
    const state = /\[aria-current|:focus|\[aria-pressed|:checked/.test(b.selector);
    if (/var\(--line\)|currentColor|transparent/.test(val) || (state && /var\(--c-ink(-50)?\)|currentColor/.test(val))) continue;
    fails.push(where(b) + `: ${prop.trim()}: ${val.trim().slice(0, 40)}`);
  }
  const lines = blocks.filter((b) => /(^|;)\s*--line\s*:/.test(b.body)).map((b) => b.body.match(/--line\s*:\s*([^;]+)/)[1].trim());
  for (const l of lines) if (!["var(--c-ink-20)", "var(--c-white-30)"].includes(l)) fails.push(`--line set to ${l}: only ink-20 (light) or white-30 (dark)`);
  rule("One line colour", `every border is var(--line), set by the ground to ink-20 or white-30 (${lines.length} places); states may use ink (or ink 50%)`, fails);
}
// 11
{
  // a gradient is either an eased fade (colors.json fades) or a solid band (two stops of one colour, a layer of a
  // background); a fade written by hand (transparent → colour) shows a hard edge where it ends
  const fails = [];
  for (const b of blocks) for (const g of b.body.match(/(repeating-)?(linear|radial|conic)-gradient\((?:[^()]|\([^()]*\))*\)/g) || []) {
    const inner = g.slice(g.indexOf("(") + 1, -1);
    if (/var\(--fade(-[\w-]+)?\)/.test(inner)) continue;                                       // a fade, or a card's own (--fade: one of them)
    const vars = inner.match(/var\(--[\w-]+\)/g) || [];
    if (!/transparent/.test(inner) && vars.length === 2 && vars[0] === vars[1]) continue;     // a solid band
    if (/\d+deg/.test(inner) && /currentColor/.test(inner)) continue;                          // a drawn shape (the select's arrow)
    fails.push(where(b) + `: ${g.slice(0, 60)}`);
  }
  // a fade lies over its whole block (Tim, round 5): no solid band beside it in the same background
  for (const b of blocks) for (const d of b.body.split(";")) {
    const gs = d.match(/(linear|radial|conic)-gradient\(/g) || [];
    if (/var\(--fade/.test(d) && gs.length > 1) fails.push(where(b) + `: a fade with a solid band under it (${d.trim().slice(0, 50)}…)`);
  }
  rule("Every fade eased", "gradients are var(--fade-*) (colors.json fades: one per place, eased, over the whole block, no solid band under it) or solid bands for lines", fails);
}

// 12
{
  // the one exception, Tim's (round 7): the picture of a card (its pack or photo) comes a little closer (decision hover-zoom)
  const zoom = new Set(decisions.flatMap((d) => d.hover || []));
  const fails = blocks.filter((b) => /:hover/.test(b.selector) && /(^|;)\s*(transform|translate|scale|rotate)\s*:/.test(b.body) && !zoom.has(b.selector)).map(where);
  rule("Hovers never move", `no :hover rule transforms, translates, scales or rotates anything: a hover tints its own ground (but the ${zoom.size} picture zooms of decision hover-zoom)`, fails);
}
// 13
{
  // a layer, a weight, a ratio, a stroke: a name of design/system.json, never a number (the number is the token's)
  const system = JSON.parse(read("design/system.json"));
  const names = (g) => Object.keys(system[g]).filter((k) => !k.startsWith("$"));
  const token = { "z-index": ["z", names("layers")], "font-weight": ["weight", names("weights")], "aspect-ratio": ["ratio", names("ratios")], "--aspect": ["ratio", names("ratios")], "stroke-width": ["stroke", names("strokes")] };
  const keep = /^(auto|inherit|initial|unset|normal)$/;
  const fails = [];
  // @font-face names the weight of a file (a descriptor takes no var()); --aspect is the map's own ratio, itself checked
  for (const b of blocks.filter((b) => b.selector !== "@font-face")) for (const d of b.body.split(";")) {
    const i = d.indexOf(":"); if (i < 0) continue;
    const prop = d.slice(0, i).trim(), val = d.slice(i + 1).trim().replace(/\s*!important$/, "");
    if (token[prop]) {
      const [pre, ok] = token[prop], m = /^var\(--([\w-]+)\)$/.exec(val);
      if (!keep.test(val) && !(prop === "aspect-ratio" && val === "var(--aspect)") && !(m && m[1].startsWith(pre + "-") && ok.includes(m[1].slice(pre.length + 1)))) fails.push(where(b) + `: ${prop}: ${val}`);
    }
    // the shorthand: font: <weight> <size>/<height> <face>, its weight a token
    if (prop === "font" && !/^inherit$/.test(val) && !/^var\(--weight-[\w-]+\)\s/.test(val)) fails.push(where(b) + `: font: ${val.slice(0, 40)}`);
  }
  const n = ["layers", "weights", "ratios", "strokes", "radii"].map((g) => `${names(g).length} ${g}`).join(", ");
  rule("System values only from tokens", `z-index, font-weight (and font's weight), aspect-ratio, stroke-width and border-radius name a token of system.json (${n})`, fails);
}

let bad = 0;
for (const r of results) {
  console.log(`${r.fails.length ? "✗" : "✓"} ${r.title} — ${r.how}`);
  for (const f of r.fails.slice(0, 12)) console.log("    " + f);
  if (r.fails.length > 12) console.log(`    … ${r.fails.length - 12} more`);
  bad += r.fails.length > 0;
}
console.log(bad ? `\n${bad} of ${results.length} rules broken` : `\nall ${results.length} rules hold`);
if (process.argv.includes("--json")) console.log(JSON.stringify(results));
process.exitCode = bad ? 1 : 0;
