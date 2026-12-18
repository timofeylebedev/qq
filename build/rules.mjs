// Design-system code rules (npm run rules; also consumed via --json by site-kit.config.mjs).
import { relative } from "node:path";
import { isMain, readJson, readText, ROOT, walk } from "./lib.mjs";
import { check, roles } from "./tokens.mjs";

const NAMED_COLORS =
  /(?<![\w-])(white|black|red|green|blue|gray|grey|silver|yellow|orange|purple|pink|navy|teal|maroon|olive|lime|aqua|fuchsia|brown|gold|beige|ivory)(?![\w-])/i;

const SCREEN_UNIT = /(?<![\w-])-?[\d.]*([sdl]?v(w|h|i|b|min|max)|cq(w|h|i|b|min|max))\b/;

const PAGE_MEDIA = {
  "--links-full": "(width >= 70em)",
  "--links": "(width >= 48em)",
  "--phone": "(width < 40em)",
  "--short": "(height < 32em)",
  "--framed": "(width >= 1616px)",
  "--mouse": "(hover: hover) and (pointer: fine)",
  "--calm": "(prefers-reduced-motion: reduce)",
  "--motion": "(prefers-reduced-motion: no-preference)"
};

const DYNAMIC_VARS = new Set([
  "--dot", "--i", "--tiles", "--cols", "--rows", "--buybar-h", "--per", "--n",
  "--ground", "--fg", "--rule", "--bleed-l", "--bleed-r", "--lines", "--sbw", "--v"
]);

/** Replace CSS comments with spaces while preserving line numbers. */
const stripCssComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));

/** Resolve CSS nesting (`&`) against enclosing non-`@` rule selectors. */
function resolveNestedSelector(stack, ownHeader) {
  const parents = stack.filter((frame) => frame.header && !frame.header.startsWith("@"));
  if (!parents.length) return ownHeader;
  let resolved = parents[0].header;
  for (const part of [...parents.slice(1).map((p) => p.header), ownHeader]) {
    const baseList = resolved.split(",").map((s) => s.trim());
    const childList = part.split(",").map((s) => s.trim());
    resolved = baseList
      .flatMap((base) =>
        childList.map((child) => (child.includes("&") ? child.replace(/&/g, base) : `${base} ${child}`))
      )
      .join(", ");
  }
  return resolved;
}

/**
 * Parse CSS rule blocks accurately across nested `@media`/`@container`/`@supports` and CSS nesting
 * (including rules that mix own declarations with nested child rules).
 * Returns declaration-bearing blocks `{ file, line, selector, body, atRule }`.
 */
export function parseCssBlocks(rawSource, file) {
  const src = stripCssComments(rawSource);
  const blocks = [];
  const stack = [];
  let line = 1;
  let tokenStart = 0;
  let tokenStartLine = 1;
  let inQuote = null;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === "\n") line++;
    if (inQuote) {
      if (ch === "\\" && i + 1 < src.length) {
        if (src[i + 1] === "\n") line++;
        i++;
      } else if (ch === inQuote) {
        inQuote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      continue;
    }

    if (ch === "{") {
      const header = src.slice(tokenStart, i).trim().replace(/\s+/g, " ");
      stack.push({
        header,
        line: tokenStartLine,
        ownBody: ""
      });
      tokenStart = i + 1;
      tokenStartLine = line;
    } else if (ch === ";") {
      if (stack.length > 0) {
        stack[stack.length - 1].ownBody += src.slice(tokenStart, i + 1);
      }
      tokenStart = i + 1;
      tokenStartLine = line;
    } else if (ch === "}") {
      const top = stack.pop();
      if (top) {
        top.ownBody += src.slice(tokenStart, i);
        if (top.ownBody.includes(":")) {
          const parentAt = [...stack].reverse().find((s) => s.header.startsWith("@"))?.header || null;
          const selector = top.header.startsWith("@")
            ? top.header
            : resolveNestedSelector(stack, top.header);
          blocks.push({
            file,
            line: top.line,
            selector,
            body: top.ownBody,
            atRule: parentAt
          });
        }
      }
      tokenStart = i + 1;
      tokenStartLine = line;
    } else if (!/\s/.test(ch) && tokenStart === i) {
      tokenStartLine = line;
    } else if (/\s/.test(ch) && src.slice(tokenStart, i).trim() === "") {
      tokenStart = i + 1;
      tokenStartLine = line;
    }
  }

  return blocks;
}

function declarationsOf(block) {
  return block.body
    .split(";")
    .filter((entry) => entry.includes(":"))
    .map((entry) => {
      const colon = entry.indexOf(":");
      return [entry.slice(0, colon).trim(), entry.slice(colon + 1).trim()];
    });
}

const formatWhere = (block) => `${block.file}:${block.line} ${block.selector.slice(0, 60)}`;

/** Evaluate all 12 QQ design-system code rules and return structured results. */
export function evaluateRules() {
  const styleFiles = walk("src/styles").filter((f) => f.endsWith(".css") && !f.endsWith(".gen.css"));
  const scriptFiles = walk("src/scripts").filter((f) => f.endsWith(".js"));
  const decisions = readJson("design/decisions.json").decisions;
  const scale = readJson("design/scale.json");
  const colors = readJson("design/colors.json");

  const blocks = styleFiles.flatMap((file) => parseCssBlocks(readText(file), relative(ROOT, file)));
  const results = [];
  const addRule = (title, how, fails) => results.push({ title, how, fails });

  // 1. Colours only from tokens
  addRule(
    "Colours only from tokens",
    `no #hex, colour functions or named colours in ${styleFiles.length} stylesheets`,
    blocks
      .filter((block) => {
        if (/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i.test(block.body)) {
          return true;
        }
        return declarationsOf(block).some(
          ([prop, val]) => !prop.startsWith("--") && NAMED_COLORS.test(val.replace(/var\([^)]*\)/g, ""))
        );
      })
      .map(formatWhere)
  );

  // 2. Sizes only from the scale
  {
    const allowedSelectors = new Set(decisions.flatMap((d) => d.css || []));
    const fails = [];
    for (const block of blocks) {
      const decls = declarationsOf(block).filter(([prop]) => prop !== "--vp");
      const selectorList = block.selector.split(",").map((s) => s.trim());
      const isAllowed =
        allowedSelectors.has(block.selector) || selectorList.some((sel) => allowedSelectors.has(sel));
      if (decls.some(([, val]) => SCREEN_UNIT.test(val)) && !isAllowed) {
        fails.push(`${formatWhere(block)} uses screen units`);
      }
      for (const [prop, val] of decls) {
        if (prop === "font-size" && !/var\(--type-|^inherit$|^max\(16px, var\(--type-body\)\)$|^12px$/.test(val)) {
          fails.push(`${formatWhere(block)} font-size: ${val}`);
        }
        if (prop === "font" && !/var\(--type-|^inherit$/.test(val)) {
          fails.push(`${formatWhere(block)} font: ${val}`);
        }
      }
    }
    addRule(
      "Sizes only from the scale",
      `font sizes are --type-* (or 16px floor / 12px counter); screen units only in ${allowedSelectors.size} rules`,
      fails
    );
  }

  // 3. Layout steps only at S, M, L
  {
    const validSteps = Object.entries(scale.steps)
      .filter(([key]) => !key.startsWith("$"))
      .map(([, val]) => val);
    const fails = [];

    for (const file of styleFiles) {
      const src = stripCssComments(readText(file));
      const rel = relative(ROOT, file);
      for (const match of src.matchAll(/@container\s+([^{]+)\{/g)) {
        const query = match[1].trim();
        const lengths = [...query.matchAll(/(\d+(?:\.\d+)?)([a-z%]+)/g)].map((m) => m[1] + m[2]);
        if (/^([\w-]+)\s*\(/.exec(query)?.[1] !== "col") {
          fails.push(`${rel}: @container ${query} must query col`);
        }
        if (!lengths.length || lengths.some((len) => !validSteps.includes(len))) {
          fails.push(`${rel}: @container ${query} not at S/M/L/max`);
        }
      }
      for (const match of src.matchAll(/@media\s+([^{]+)\{/g)) {
        const query = match[1].trim();
        if (!/^(not )?\(--[\w-]+\)$/.test(query) && !file.endsWith("media.css")) {
          fails.push(`${rel}: @media ${query}`);
        }
      }
    }

    for (const file of scriptFiles) {
      const rel = relative(ROOT, file);
      for (const match of readText(file).matchAll(/matchMedia\(\s*(["'`])(.+?)\1\s*\)/g)) {
        if (!/^\(prefers-reduced-motion: reduce\)$|^\(width >= 48em\)$|^\(width < 40em\)$/.test(match[2])) {
          fails.push(`${rel}: matchMedia(${match[2]})`);
        }
      }
    }

    const mediaSrc = stripCssComments(readText("src/styles/base/media.css"));
    for (const match of mediaSrc.matchAll(/@custom-media\s+(--[\w-]+)\s+([^;]+);/g)) {
      if (PAGE_MEDIA[match[1]] !== match[2].trim()) {
        fails.push(`media.css: ${match[1]} ${match[2].trim()}`);
      }
    }

    addRule(
      "Layout steps only at S, M, L",
      `container queries at ${validSteps.join(", ")} on col; media only through media.css`,
      fails
    );
  }

  // 4. No rounded corners
  addRule(
    "No rounded corners",
    "border-radius only 999px, 50%, or 0",
    blocks
      .filter((block) => {
        const badRadius = [
          ...block.body.matchAll(/border(-(top|bottom|start|end)-(left|right|start|end))?-radius\s*:\s*([^;]+)/g)
        ].some((m) => !/^(999px|50%|0)$/.test(m[4].trim()));
        return badRadius || /clip-path\s*:[^;]*\bround\b/.test(block.body);
      })
      .map(formatWhere)
  );

  // 5. Motion only from motion.css
  {
    const fails = [];
    for (const block of blocks) {
      if (block.atRule?.startsWith("@keyframes") || /^@keyframes/.test(block.selector)) continue;
      for (const [prop, val] of declarationsOf(block)) {
        if (!/^(transition|animation)(-duration|-timing-function|-delay)?$/.test(prop)) continue;
        const stripped = val.replace(/var\([^)]*\)/g, "").replace(/\b0s\b/g, "");
        if (!/\d(m?s)\b|cubic-bezier|\bease\b|linear\b/.test(stripped)) continue;
        if (prop === "animation" && /hero-drift/.test(val)) continue;
        if (/opacity 0\.3s var\(--ease-out\)/.test(val)) continue;
        fails.push(`${formatWhere(block)}: ${prop}: ${val.slice(0, 50)}`);
      }
    }
    addRule("Motion only from motion.css", "transitions use var(--t-*) and var(--ease-*)", fails);
  }

  // 6. Faces only through tokens
  addRule(
    "Faces only through tokens",
    "font-family is var(--sans) or var(--mono)",
    blocks
      .filter((block) => {
        if (block.file.endsWith("base.css") || block.file.endsWith("fonts.css")) return false;
        const badFamily = /font-family\s*:(?!\s*(var\(--(sans|mono|digits)\)|"(Apercu|PT Mono|Technology)"))/.test(
          block.body
        );
        const badShorthand = declarationsOf(block).some(
          ([prop, val]) => prop === "font" && !/var\(--(sans|mono|digits)\)$|^inherit$/.test(val)
        );
        return badFamily || badShorthand;
      })
      .map(formatWhere)
  );

  // 7. Every token defined and used
  {
    const allCss = styleFiles.map(readText).join("\n") + readText("src/styles/base/tokens.gen.css");
    const allJs = scriptFiles.map(readText).join("\n");
    const defined = new Set([...allCss.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    for (const match of allJs.matchAll(/setProperty\(\s*["'`](--[\w-]+)["'`]|["'`;\s](--[\w-]+)\s*:/g)) {
      defined.add(match[1] || match[2]);
    }
    const used = new Set([...(allCss + allJs).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));

    const fails = [...used]
      .filter((name) => !defined.has(name) && !DYNAMIC_VARS.has(name))
      .map((name) => `${name} is used but never defined`);

    const scaleTokens = roles(scale).map((role) => role.css);
    for (const token of scaleTokens) {
      if (!used.has(token)) fails.push(`${token} (design/scale.json) is never used`);
    }

    addRule("Every token defined and used", `${used.size} variables used, ${scaleTokens.length} scale roles`, fails);
  }

  // 8. Scale rules
  {
    let fails = [];
    try {
      check(scale, colors);
    } catch (err) {
      fails = err.message
        .split("\n")
        .slice(1)
        .map((line) => line.trim());
    }
    addRule(
      "The scale holds its own rules",
      `${roles(scale).length} roles, ${scale.type.relations.pairs.length} type pairs, ${colors.contrast.pairs.length} colour pairs`,
      fails
    );
  }

  // 9. Decisions complete
  {
    const fails = decisions
      .filter((d) => !d.id || !d.kind || !d.what || !d.why || !d.decided)
      .map((d) => `${d.id || "?"} missing field`);
    const seen = new Set();
    for (const d of decisions) {
      if (d.id && seen.has(d.id)) fails.push(`${d.id} twice`);
      seen.add(d.id);
    }
    addRule("Every decision complete", `${decisions.length} decisions`, fails);
  }

  // 10. One line colour
  {
    const fails = [];
    const lineDefs = [];
    for (const block of blocks) {
      for (const [prop, val] of declarationsOf(block)) {
        if (prop === "--line") {
          lineDefs.push(val);
          if (!["var(--c-ink-20)", "var(--c-white-30)"].includes(val)) {
            fails.push(`--line set to ${val}`);
          }
        }
        if (!/^border(-(top|bottom|left|right|inline|block)(-(start|end))?)?(-color)?$/.test(prop)) continue;
        if (!/var\(--|currentColor/.test(val)) continue;
        const isState = /\[aria-current|:focus|\[aria-pressed|:checked/.test(block.selector);
        const allowed =
          /var\(--line\)|currentColor|transparent/.test(val) ||
          (isState && /var\(--c-ink(-50)?\)|currentColor/.test(val));
        if (!allowed) fails.push(`${formatWhere(block)}: ${prop}: ${val.slice(0, 40)}`);
      }
    }
    addRule("One line colour", `every border is var(--line) (${lineDefs.length} places)`, fails);
  }

  // 11. Every fade eased
  {
    const fails = [];
    for (const block of blocks) {
      const gradients = block.body.match(/(repeating-)?(linear|radial|conic)-gradient\((?:[^()]|\([^()]*\))*\)/g) || [];
      for (const grad of gradients) {
        const inner = grad.slice(grad.indexOf("(") + 1, -1);
        const vars = inner.match(/var\(--[\w-]+\)/g) || [];
        const isEased = /var\(--fade(-[\w-]+)?\)/.test(inner);
        const isSolidBand = !/transparent/.test(inner) && vars.length === 2 && vars[0] === vars[1];
        const isCurrentColorBand = /\d+deg/.test(inner) && /currentColor/.test(inner);
        if (!isEased && !isSolidBand && !isCurrentColorBand) {
          fails.push(`${formatWhere(block)}: ${grad.slice(0, 60)}`);
        }
      }
      for (const [, val] of declarationsOf(block)) {
        const count = (val.match(/(linear|radial|conic)-gradient\(/g) || []).length;
        if (/var\(--fade/.test(val) && count > 1) {
          fails.push(`${formatWhere(block)}: fade with solid band`);
        }
      }
    }
    addRule("Every fade eased", "gradients are var(--fade-*) or solid bands", fails);
  }

  // 12. Hovers never move
  {
    const allowedHoverZoom = new Set(decisions.flatMap((d) => d.hover || []));
    addRule(
      "Hovers never move",
      `no :hover transforms (except ${allowedHoverZoom.size} hover-zoom selectors)`,
      blocks
        .filter(
          (block) =>
            /:hover/.test(block.selector) &&
            /(^|;)\s*(transform|translate|scale|rotate)\s*:/.test(block.body) &&
            !allowedHoverZoom.has(block.selector)
        )
        .map(formatWhere)
    );
  }

  return results;
}

if (isMain(import.meta.url)) {
  const results = evaluateRules();
  const broken = results.filter((r) => r.fails.length > 0).length;

  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(results));
  } else {
    for (const rule of results) {
      console.log(`${rule.fails.length ? "✗" : "✓"} ${rule.title} — ${rule.how}`);
      for (const fail of rule.fails.slice(0, 12)) console.log("    " + fail);
      if (rule.fails.length > 12) console.log(`    … ${rule.fails.length - 12} more`);
    }
    console.log(broken ? `\n${broken} of ${results.length} rules broken` : `\nall ${results.length} rules hold`);
  }

  process.exitCode = broken ? 1 : 0;
}
