// Generate SVG seven-segment countdown digits from design/digits.json.
import { readJson } from "./lib.mjs";

const SEGMENT_MAP = {
  0: "abcdef",
  1: "bc",
  2: "abdeg",
  3: "abcdg",
  4: "bcfg",
  5: "acdfg",
  6: "cdefg",
  7: "abc",
  8: "abcdefg",
  9: "abcfg"
};
const SEGMENTS = "abcdefg";

export const readSettings = () => readJson("design/digits.json").settings;
export const settings = readSettings();

/** Return the lit segment string ("abcdefg" subset) for digit 0..9, or "" for non-digits. */
export function litOf(opts, digit) {
  const base = SEGMENT_MAP[digit];
  if (!base) return "";
  return (
    base +
    (digit === 6 && opts.tail6 ? "a" : "") +
    (digit === 9 && opts.tail9 ? "d" : "") +
    (digit === 7 && opts.hook7 ? "f" : "")
  );
}

function geometry(opts = readSettings()) {
  const colonAdvance = Math.round(opts.dot + 2 * opts.colonSide);
  const advance = opts.fit3em ? (3000 - 2 * colonAdvance) / 6 : opts.advance;
  const width = Math.max(advance - 2 * opts.side, 2 * opts.stroke + 40);
  const height = opts.height;
  const stroke = opts.stroke;
  const halfStroke = stroke / 2;
  const slit = opts.slit;
  const side = opts.side;
  const midY = halfStroke + opts.middle * (height - stroke);
  const slitDiag = slit / Math.SQRT2;
  const bevelDepth = Math.min(Math.max(opts.tip, 0), 0.999) * halfStroke * Math.SQRT2;
  const lambda = Math.min(Math.max(opts.corner ?? 1, 0), 1) / 2;
  const xLeft = side + halfStroke;
  const xRight = side + width - halfStroke;

  const normalize = ([x, y]) => {
    const len = Math.hypot(x, y) || 1;
    return [x / len, y / len];
  };

  const endCap = (u0, v, orient, cornerRatio) => {
    const outer = [u0 + slitDiag - halfStroke, v + orient * halfStroke];
    const inner = [u0 + slitDiag + halfStroke, v - orient * halfStroke];
    const peak = [
      outer[0] + cornerRatio * (inner[0] - outer[0]),
      outer[1] + cornerRatio * (inner[1] - outer[1])
    ];
    const shoulder = [u0 + slitDiag - halfStroke + 4 * halfStroke * cornerRatio, v + orient * halfStroke];
    const dirShoulder = cornerRatio > 1e-6 ? normalize([shoulder[0] - peak[0], shoulder[1] - peak[1]]) : [1, 0];
    const dirInner = normalize([inner[0] - peak[0], inner[1] - peak[1]]);
    const lenShoulder = cornerRatio > 1e-6 ? Math.hypot(shoulder[0] - peak[0], shoulder[1] - peak[1]) : 2 * halfStroke;
    const lenInner = Math.hypot(inner[0] - peak[0], inner[1] - peak[1]);
    const tip = bevelDepth > 0.5
      ? [
          [
            peak[0] + dirShoulder[0] * Math.min(bevelDepth, lenShoulder * 0.9),
            peak[1] + dirShoulder[1] * Math.min(bevelDepth, lenShoulder * 0.9)
          ],
          [
            peak[0] + dirInner[0] * Math.min(bevelDepth, lenInner * 0.9),
            peak[1] + dirInner[1] * Math.min(bevelDepth, lenInner * 0.9)
          ]
        ]
      : [peak];
    const pts = [shoulder, ...tip, inner];
    return orient > 0 ? pts : pts.reverse();
  };

  const segmentBar = (u0, u1, v, horizontal, orient, cornerStart, cornerEnd) => {
    const startPts = endCap(u0, v, orient, cornerStart ? lambda : 0.5);
    const endPts = endCap(-u1, v, orient, cornerEnd ? lambda : 0.5)
      .map(([u, vv]) => [-u, vv])
      .reverse();
    const pts = [...startPts, ...endPts];
    return horizontal ? pts : pts.map(([u, vv]) => [vv, u]);
  };

  const rect = (x0, y0, x1, y1) => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1]
  ];

  const rawSegments = opts.ends === "block"
    ? {
        a: rect(side + stroke + slit, height - stroke, side + width - stroke - slit, height),
        g: rect(side + stroke + slit, midY - halfStroke, side + width - stroke - slit, midY + halfStroke),
        d: rect(side + stroke + slit, 0, side + width - stroke - slit, stroke),
        f: rect(side, midY + slit / 2, side + stroke, height),
        e: rect(side, 0, side + stroke, midY - slit / 2),
        b: rect(side + width - stroke, midY + slit / 2, side + width, height),
        c: rect(side + width - stroke, 0, side + width, midY - slit / 2)
      }
    : {
        a: segmentBar(xLeft, xRight, height - halfStroke, true, 1, true, true),
        g: segmentBar(xLeft, xRight, midY, true, 1, false, false),
        d: segmentBar(xLeft, xRight, halfStroke, true, -1, true, true),
        f: segmentBar(midY, height - halfStroke, xLeft, false, -1, false, true),
        e: segmentBar(halfStroke, midY, xLeft, false, -1, true, false),
        b: segmentBar(midY, height - halfStroke, xRight, false, 1, false, true),
        c: segmentBar(halfStroke, midY, xRight, false, 1, true, false)
      };

  const slantTan = Math.tan((opts.slant * Math.PI) / 180);
  const dotRadius = opts.dot / 2;
  const centerX = colonAdvance / 2;
  const dotOffset = opts.spread * (height / 2 - halfStroke);

  const dotPoly = (cy) =>
    opts.dotShape === "diamond"
      ? [
          [centerX, cy - dotRadius * Math.SQRT2],
          [centerX + dotRadius * Math.SQRT2, cy],
          [centerX, cy + dotRadius * Math.SQRT2],
          [centerX - dotRadius * Math.SQRT2, cy]
        ]
      : rect(centerX - dotRadius, cy - dotRadius, centerX + dotRadius, cy + dotRadius);

  const slantAndDedupe = (poly) =>
    poly
      .map(([x, y]) => [Math.round(x + (y - height / 2) * slantTan), Math.round(y)])
      .filter((pt, idx, list) => {
        const next = list[(idx + 1) % list.length];
        return pt[0] !== next[0] || pt[1] !== next[1];
      });

  return {
    advance,
    colonAdvance,
    height,
    segments: Object.fromEntries([...SEGMENTS].map((s) => [s, slantAndDedupe(rawSegments[s])])),
    colon: [dotPoly(midY - dotOffset), dotPoly(midY + dotOffset)].map(slantAndDedupe)
  };
}

function toPathD(polygons, height, offsetX) {
  return polygons
    .map((poly) => "M" + poly.map(([x, y]) => `${x + offsetX} ${height - y}`).join("L") + "Z")
    .join("");
}

/** Render an inline SVG string for a seven-segment pattern such as "00:00:00". */
export function digitsSVG(pattern = "00:00:00", { cls = "digits", p = readSettings(), lit = true } = {}) {
  const geom = geometry(p);
  let cursorX = 0;
  let body = "";

  for (const ch of pattern) {
    if (ch === ":") {
      const d = toPathD(geom.colon, geom.height, Math.round(cursorX));
      body += `<path class="sg${lit ? " on" : ""}" data-colon d="${d}"/>`;
      cursorX += geom.colonAdvance;
      continue;
    }
    const digit = /^[0-9]$/.test(ch) ? Number(ch) : -1;
    const active = litOf(p, digit);
    const offsetX = Math.round(cursorX);
    const paths = [...SEGMENTS]
      .map((seg) => {
        const on = lit && active.includes(seg) ? " on" : "";
        return `<path class="sg${on}" data-s="${seg}" d="${toPathD([geom.segments[seg]], geom.height, offsetX)}"/>`;
      })
      .join("");
    body += `<g data-cell>${paths}</g>`;
    cursorX += geom.advance;
  }

  const litTable = Array.from({ length: 10 }, (_, d) => litOf(p, d)).join(" ");
  return `<svg class="${cls}" viewBox="0 0 ${Math.round(cursorX)} ${geom.height}" aria-hidden="true" focusable="false" data-lit="${litTable}">${body}</svg>`;
}
