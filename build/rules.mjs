// Design-system code rules (npm run rules; also consumed via --json by site-kit.config.mjs).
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

const blocks = [];
for (const f of styles) {
  const src = read(f).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  for (const m of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    blocks.push({ file: relative(root, f), line: src.slice(0, m.index).split("\n").length, selector: m[1].trim().replace(/\s+/g, " "), body: m[2] });
  }
}
const where = (b) => `${b.file}:${b.line} ${b.selector.slice(0, 60)}`;
const declsOf = (b) => b.body.split(";").filter((d) => d.includes(":")).map((d) => { const i = d.indexOf(":"); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; });
const results = [], rule = (title, how, fails) => results.push({ title, how, fails });

// 1. Colours only from tokens
const NAMED = /(?<![\w-])(white|black|red|green|blue|gray|grey|silver|yellow|orange|purple|pink|navy|teal|maroon|olive|lime|aqua|fuchsia|brown|gold|beige|ivory)(?![\w-])/i;
rule("Colours only from tokens", `no #hex, colour functions or named colours in ${styles.length} stylesheets`,
  blocks.filter((b) => /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i.test(b.body) ||
    declsOf(b).some(([p, v]) => !p.startsWith("--") && NAMED.test(v.replace(/var\([^)]*\)/g, "")))).map(where));

// 2. Sizes only from the scale
{
  const allowed = new Set(decisions.flatMap((d) => d.css || [])), unit = /(?<![\w-])-?[\d.]*([sdl]?v(w|h|i|b|min|max)|cq(w|h|i|b|min|max))\b/, fails = [];
  for (const b of blocks) {
    const ds = declsOf(b).filter(([p]) => p !== "--vp");
    if (ds.some(([, v]) => unit.test(v)) && ![...allowed].some((s) => b.selector === s || b.selector.split(",").map((x) => x.trim()).includes(s))) fails.push(where(b) + " uses screen units");
    for (const [p, v] of ds) {
      if (p === "font-size" && !/var\(--type-|^inherit$|^max\(16px, var\(--type-body\)\)$|^12px$/.test(v)) fails.push(where(b) + ` font-size: ${v}`);
      if (p === "font" && !/var\(--type-|^inherit$/.test(v)) fails.push(where(b) + ` font: ${v}`);
    }
  }
  rule("Sizes only from the scale", `font sizes are --type-* (or 16px floor / 12px counter); screen units only in ${allowed.size} rules`, fails);
}

// 3. Layout steps only at S, M, L
{
  const steps = Object.entries(scale.steps).filter(([k]) => !k.startsWith("$")).map(([, v]) => v), fails = [];
  for (const f of styles) {
    const src = read(f).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of src.matchAll(/@container\s+([^{]+)\{/g)) {
      const q = m[1].trim(), lens = [...q.matchAll(/(\d+(?:\.\d+)?)([a-z%]+)/g)].map((x) => x[1] + x[2]);
      if (/^([\w-]+)\s*\(/.exec(q)?.[1] !== "col") fails.push(`${relative(root, f)}: @container ${q} must query col`);
      if (!lens.length || lens.some((v) => !steps.includes(v))) fails.push(`${relative(root, f)}: @container ${q} not at S/M/L/max`);
    }
    for (const m of src.matchAll(/@media\s+([^{]+)\{/g)) if (!/^(not )?\(--[\w-]+\)$/.test(m[1].trim()) && !f.endsWith("media.css")) fails.push(`${relative(root, f)}: @media ${m[1].trim()}`);
  }
  for (const f of scripts) for (const m of read(f).matchAll(/matchMedia\(\s*(["'`])(.+?)\1\s*\)/g)) if (!/^\(prefers-reduced-motion: reduce\)$|^\(width >= 48em\)$|^\(width < 40em\)$/.test(m[2])) fails.push(`${relative(root, f)}: matchMedia(${m[2]})`);
  const PAGE = { "--links-full": "(width >= 70em)", "--links": "(width >= 48em)", "--phone": "(width < 40em)", "--short": "(height < 32em)", "--framed": "(width >= 1616px)", "--mouse": "(hover: hover) and (pointer: fine)", "--calm": "(prefers-reduced-motion: reduce)", "--motion": "(prefers-reduced-motion: no-preference)" };
  for (const m of read("src/styles/base/media.css").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/@custom-media\s+(--[\w-]+)\s+([^;]+);/g)) if (PAGE[m[1]] !== m[2].trim()) fails.push(`media.css: ${m[1]} ${m[2].trim()}`);
  rule("Layout steps only at S, M, L", `container queries at ${steps.join(", ")} on col; media only through media.css`, fails);
}

// 4. No rounded corners
rule("No rounded corners", "border-radius only 999px, 50%, or 0",
  blocks.filter((b) => [...b.body.matchAll(/border(-(top|bottom|start|end)-(left|right|start|end))?-radius\s*:\s*([^;]+)/g)].some((m) => !/^(999px|50%|0)$/.test(m[4].trim())) || /clip-path\s*:[^;]*\bround\b/.test(b.body)).map(where));

// 5. Motion only from motion.css
{
  const fails = [];
  for (const b of blocks) if (!/@keyframes/.test(b.selector)) for (const [p, v] of declsOf(b)) {
    if (/^(transition|animation)(-duration|-timing-function|-delay)?$/.test(p) && /\d(m?s)\b|cubic-bezier|\bease\b|linear\b/.test(v.replace(/var\([^)]*\)/g, "").replace(/\b0s\b/g, ""))) {
      if (!(p === "animation" && /hero-drift/.test(v)) && !/opacity 0\.3s var\(--ease-out\)/.test(v)) fails.push(`${where(b)}: ${p}: ${v.slice(0, 50)}`);
    }
  }
  rule("Motion only from motion.css", "transitions use var(--t-*) and var(--ease-*)", fails);
}

// 6. Faces only through tokens
rule("Faces only through tokens", "font-family is var(--sans) or var(--mono)",
  blocks.filter((b) => !b.file.endsWith("base.css") && !b.file.endsWith("fonts.css") &&
    (/font-family\s*:(?!\s*(var\(--(sans|mono|digits)\)|"(Apercu|PT Mono|Technology)"))/.test(b.body) || declsOf(b).some(([p, v]) => p === "font" && !/var\(--(sans|mono|digits)\)$|^inherit$/.test(v)))).map(where));

// 7. Every token defined and used
{
  const all = styles.map(read).join("\n") + read("src/styles/base/tokens.gen.css");
  const defined = new Set([...all.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const used = new Set([...(all + scripts.map(read).join("\n")).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  const dyn = new Set(["--dot", "--i", "--tiles", "--cols", "--rows", "--buybar-h", "--per", "--n", "--ground", "--fg", "--rule", "--bleed-l", "--bleed-r", "--lines", "--sbw", "--v"]);
  const fails = [...used].filter((v) => !defined.has(v) && !dyn.has(v)).map((v) => `${v} is used but never defined`);
  const tokens = roles(scale).map((r) => r.css);
  for (const t of tokens) if (!used.has(t)) fails.push(`${t} (design/scale.json) is never used`);
  rule("Every token defined and used", `${used.size} variables used, ${tokens.length} scale roles`, fails);
}

// 8. Scale rules
{ let fails = []; try { check(scale, colors); } catch (e) { fails = e.message.split("\n").slice(1).map((s) => s.trim()); } rule("The scale holds its own rules", `${roles(scale).length} roles, ${scale.type.relations.pairs.length} type pairs, ${colors.contrast.pairs.length} colour pairs`, fails); }

// 9. Decisions complete
{
  const fails = decisions.filter((d) => !d.id || !d.kind || !d.what || !d.why || !d.decided).map((d) => `${d.id || "?"} missing field`);
  const ids = decisions.map((d) => d.id); ids.forEach((id, i) => ids.indexOf(id) !== i && fails.push(`${id} twice`));
  rule("Every decision complete", `${decisions.length} decisions`, fails);
}

// 10. One line colour
{
  const fails = [], lines = [];
  for (const b of blocks) for (const [p, v] of declsOf(b)) {
    if (p === "--line") { lines.push(v); if (!["var(--c-ink-20)", "var(--c-white-30)"].includes(v)) fails.push(`--line set to ${v}`); }
    if (!/^border(-(top|bottom|left|right|inline|block)(-(start|end))?)?(-color)?$/.test(p) || !/var\(--|currentColor/.test(v)) continue;
    const state = /\[aria-current|:focus|\[aria-pressed|:checked/.test(b.selector);
    if (!/var\(--line\)|currentColor|transparent/.test(v) && !(state && /var\(--c-ink(-50)?\)|currentColor/.test(v))) fails.push(`${where(b)}: ${p}: ${v.slice(0, 40)}`);
  }
  rule("One line colour", `every border is var(--line) (${lines.length} places)`, fails);
}

// 11. Every fade eased
{
  const fails = [];
  for (const b of blocks) {
    for (const g of b.body.match(/(repeating-)?(linear|radial|conic)-gradient\((?:[^()]|\([^()]*\))*\)/g) || []) {
      const inner = g.slice(g.indexOf("(") + 1, -1), vars = inner.match(/var\(--[\w-]+\)/g) || [];
      if (/var\(--fade(-[\w-]+)?\)/.test(inner) || (!/transparent/.test(inner) && vars.length === 2 && vars[0] === vars[1]) || (/\d+deg/.test(inner) && /currentColor/.test(inner))) continue;
      fails.push(`${where(b)}: ${g.slice(0, 60)}`);
    }
    for (const [, v] of declsOf(b)) if (/var\(--fade/.test(v) && (v.match(/(linear|radial|conic)-gradient\(/g) || []).length > 1) fails.push(`${where(b)}: fade with solid band`);
  }
  rule("Every fade eased", "gradients are var(--fade-*) or solid bands", fails);
}

// 12. Hovers never move
{
  const zoom = new Set(decisions.flatMap((d) => d.hover || []));
  rule("Hovers never move", `no :hover transforms (except ${zoom.size} hover-zoom selectors)`,
    blocks.filter((b) => /:hover/.test(b.selector) && /(^|;)\s*(transform|translate|scale|rotate)\s*:/.test(b.body) && !zoom.has(b.selector)).map(where));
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
