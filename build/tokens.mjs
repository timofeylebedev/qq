// Generate src/styles/base/tokens.gen.css from design/scale.json, design/colors.json, and design/digits.json.
// Kept self-contained (zero relative imports) so site-kit studio can run it in an isolated copy directory.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = resolve(import.meta.dirname, "..");
const readJson = (path) => JSON.parse(readFileSync(resolve(ROOT, path), "utf8"));
const round4 = (n) => Math.round(n * 1e4) / 1e4;

/** Flatten type and space roles from design/scale.json into a uniform list. */
export function roles(scale) {
  const typeRoles = Object.entries(scale.type.roles).map(([name, role]) => ({
    name,
    kind: "type",
    from: role.px[0],
    to: role.px[1],
    label: !!role.label,
    family: role.family,
    css: "--" + name.replace("/", "-"),
    use: role.use
  }));
  const spaceRoles = Object.entries(scale.space.roles).map(([name, role]) => ({
    name,
    kind: role.size ? "size" : "space",
    from: role.px[0],
    to: role.px[1],
    css: role.css,
    use: role.use
  }));
  return [...typeRoles, ...spaceRoles];
}

/** Expand the piecewise step ladder from design/scale.json. */
export function ladder(scale) {
  const out = [0];
  for (const [step, upTo] of scale.ladder.steps) {
    for (let value = out.at(-1) + step; value <= upTo; value += step) out.push(value);
  }
  return out;
}

/** Linear width-equivalent mapping for viewport height (`--vp`). */
export function heightLine(range) {
  const times = (range.to - range.from) / (range.height.to - range.height.from);
  return { times, minus: times * range.height.from - range.from };
}

/** Evaluate a role's pixel value at viewport width `vp`. */
export function at(role, vp, range) {
  const ratio = Math.min(1, Math.max(0, (vp - range.from) / (range.to - range.from)));
  return role.from + (role.to - role.from) * ratio;
}

/** Parse #rgb, #rgba, #rrggbb, or #rrggbbaa hex color into [r, g, b, a] (0..255). */
function parseHex(hex, label = "colour") {
  if (typeof hex !== "string" || !hex.startsWith("#")) {
    throw new Error(`tokens.mjs: invalid hex for ${label}: ${String(hex)}`);
  }
  const raw = hex.slice(1);
  if (raw.length === 3 || raw.length === 4) {
    const expanded = [...raw].map((ch) => ch + ch).join("");
    return parseHex("#" + expanded, label);
  }
  if (raw.length !== 6 && raw.length !== 8) {
    throw new Error(`tokens.mjs: invalid hex length for ${label}: ${hex}`);
  }
  const channels = [0, 2, 4, 6].map((idx) => (idx < raw.length ? parseInt(raw.slice(idx, idx + 2), 16) : 255));
  if (channels.some((c) => Number.isNaN(c))) {
    throw new Error(`tokens.mjs: non-hex digit in ${label}: ${hex}`);
  }
  return channels;
}

function compositeOver(fgHex, bgHex) {
  const [fr, fg, fb, fa] = parseHex(fgHex);
  const [br, bg, bb] = parseHex(bgHex);
  const alpha = fa / 255;
  return [
    fr * alpha + br * (1 - alpha),
    fg * alpha + bg * (1 - alpha),
    fb * alpha + bb * (1 - alpha)
  ];
}

function relativeLuminance(rgb) {
  const weights = [0.2126, 0.7152, 0.0722];
  return rgb.reduce((sum, channel, idx) => {
    const norm = channel / 255;
    const linear = norm <= 0.03928 ? norm / 12.92 : ((norm + 0.055) / 1.055) ** 2.4;
    return sum + linear * weights[idx];
  }, 0);
}

/** WCAG 2.1 contrast ratio between two hex colours (handling alpha over white). */
export function contrast(fgHex, bgHex) {
  const groundRgb = compositeOver(bgHex, "#ffffff");
  const groundHex = "#" + groundRgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
  const shownRgb = compositeOver(fgHex, groundHex);
  const [lighter, darker] = [relativeLuminance(shownRgb), relativeLuminance(groundRgb)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

function toCssColor(hex, label) {
  const [r, g, b, a] = parseHex(hex, label);
  return a === 255 ? hex : `rgb(${r} ${g} ${b} / ${Math.round((a / 255) * 100) / 100})`;
}

/** Validate scale ladder, type relations, and WCAG colour contrast pairs. */
export function check(scale, colors) {
  const errors = [];
  const validSteps = new Set(ladder(scale));
  const byName = new Map(roles(scale).map((role) => [role.name, role]));

  for (const role of byName.values()) {
    if (role.kind === "size") continue;
    for (const endPx of [role.from, role.to]) {
      if (!validSteps.has(endPx)) errors.push(`${role.name}: ${endPx} is not on the ladder`);
    }
  }

  const relations = scale.type.relations;
  for (const [largerName, smallerName] of relations.pairs) {
    const larger = byName.get(largerName);
    const smaller = byName.get(smallerName);
    if (!larger || !smaller) {
      errors.push(`type.relations: no role ${larger ? smallerName : largerName}`);
      continue;
    }
    for (const end of ["from", "to"]) {
      if (larger[end] / smaller[end] < relations.min - 1e-9) {
        errors.push(`${largerName} / ${smallerName} at ${scale.range[end]} < ×${relations.min}`);
      }
    }
  }

  for (const [fgName, bgName, minRatio] of colors.contrast.pairs) {
    const fgHex = colors.colors[fgName];
    const bgHex = colors.colors[bgName];
    if (!fgHex || !bgHex) {
      errors.push(`colour contrast pair references missing token: ${!fgHex ? fgName : bgName}`);
      continue;
    }
    const ratio = contrast(fgHex, bgHex);
    if (!(ratio >= minRatio)) {
      errors.push(`colour ${fgName} on ${bgName}: ${ratio.toFixed(2)}:1 < ${minRatio}:1`);
    }
  }

  if (errors.length) {
    throw new Error("design/ breaks its own rules:\n  " + errors.join("\n  "));
  }
}

/** Generate an eased multi-stop gradient token value from a cubic-bezier curve. */
export function fade(hex, { curve: [x1, y1, x2, y2], stops, reach = 1, depth = 1 }) {
  if (!Number.isInteger(stops) || stops < 2) {
    throw new Error(`tokens.mjs: fade stops must be an integer >= 2 (got ${stops})`);
  }
  const bezier = (t, p1, p2) => 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3;
  const yAt = (x) => {
    let lo = 0;
    let hi = 1;
    for (let iter = 0; iter < 40; iter++) {
      const mid = (lo + hi) / 2;
      if (bezier(mid, x1, x2) < x) lo = mid;
      else hi = mid;
    }
    return bezier((lo + hi) / 2, y1, y2);
  };
  const [r, g, b] = parseHex(hex, "fade");
  return Array.from({ length: stops }, (_, idx) => {
    const x = idx / (stops - 1);
    const alpha = +(depth * Math.min(1, Math.max(0, yAt(x)))).toFixed(3);
    const pct = +(x * reach * 100).toFixed(2);
    return `rgb(${r} ${g} ${b} / ${alpha}) ${pct}%`;
  }).join(", ");
}

function cssRoleValue(role, range) {
  const fmt = (px) => (px === 0 ? "0px" : role.kind === "type" ? `${round4(px / 16)}rem` : `${px}px`);
  if (role.from === role.to) return fmt(role.from);
  const lo = fmt(Math.min(role.from, role.to));
  const hi = fmt(Math.max(role.from, role.to));
  const startRem = round4(range.from / 16);
  return `clamp(${lo}, calc(${fmt(role.from)} + (var(--vp) - ${startRem}rem) * ${role.to - role.from} / ${range.to - range.from}), ${hi})`;
}

/** Format `times * unit - offset` cleanly for positive, zero, or negative offsets. */
function heightTerm(times, unit, offsetRem) {
  if (offsetRem === 0) return `${times} * 100${unit}`;
  return offsetRem > 0
    ? `${times} * 100${unit} - ${offsetRem}rem`
    : `${times} * 100${unit} + ${Math.abs(offsetRem)}rem`;
}

/** Validate design tokens and write src/styles/base/tokens.gen.css if changed. */
export function generate() {
  const scale = readJson("design/scale.json");
  const colors = readJson("design/colors.json");
  const digits = readJson("design/digits.json").settings;
  check(scale, colors);

  const { times, minus } = heightLine(scale.range);
  const offsetRem = round4(minus / 16);
  const allRoles = roles(scale);

  const fadeLines = Object.entries(colors.fades || {})
    .filter(([key]) => !key.startsWith("$"))
    .flatMap(([key, spec]) => {
      const colorNames = [].concat(spec.color);
      return colorNames.map((colorName) => {
        const hex = colors.colors[colorName];
        if (!hex) throw new Error(`tokens.mjs: fade "${key}" references unknown colour "${colorName}"`);
        const suffix = colorNames.length > 1 ? `-${colorName}` : "";
        return `  --fade-${key}${suffix}: ${fade(hex, spec)};`;
      });
    });

  const lines = [
    "/* Generated by build/tokens.mjs — do not edit. */",
    ":root {",
    `  --vp: min(100vw, ${heightTerm(times, "vh", offsetRem)});`,
    `  --vp: min(100vw, ${heightTerm(times, "svh", offsetRem)});`,
    ...allRoles.map((role) => `  ${role.css}: ${cssRoleValue(role, scale.range)};`),
    ...Object.entries(scale.type.lineHeight).map(([key, val]) => `  --lh-${key}: ${val};`),
    ...Object.entries(scale.type.tracking).map(([key, val]) => `  --track-${key}: ${val};`),
    ...Object.entries(colors.colors).map(([key, val]) => `  --c-${key}: ${toCssColor(val, key)};`),
    ...fadeLines,
    `  --trace-dark: ${digits.traceDark};`,
    `  --t-seg-off: ${digits.fade / 1000}s;`,
    `  --t-seg-on: ${Math.round(digits.fade * 0.6) / 1000}s;`,
    ...colors.descriptors.families.map(([key, val]) => `  --c-taste-${key}: ${val};`),
    "}",
    ""
  ];

  const outPath = resolve(ROOT, "src/styles/base/tokens.gen.css");
  const content = lines.join("\n");
  if (!existsSync(outPath) || readFileSync(outPath, "utf8") !== content) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, content);
  }
  return { roles: allRoles.length, colors: Object.keys(colors.colors).length };
}

function isDirectRun() {
  if (!process.argv[1]) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
  }
}

if (isDirectRun()) {
  const counts = generate();
  console.log(`tokens.gen.css: ${counts.roles} sizes, ${counts.colors} colours, rules hold`);
}
