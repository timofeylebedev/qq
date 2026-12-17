// Generate SVG seven-segment countdown digits from design/digits.json.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const MAP = { 0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg", 5: "acdfg", 6: "cdefg", 7: "abc", 8: "abcdefg", 9: "abcfg" };
const SEGS = "abcdefg";
export const settings = JSON.parse(readFileSync(resolve(import.meta.dirname, "../design/digits.json"), "utf8")).settings;
export const litOf = (p, d) => MAP[d] + (d === 6 && p.tail6 ? "a" : "") + (d === 9 && p.tail9 ? "d" : "") + (d === 7 && p.hook7 ? "f" : "");

function geometry(p = settings) {
  const C = Math.round(p.dot + 2 * p.colonSide), A = p.fit3em ? (3000 - 2 * C) / 6 : p.advance;
  const w = Math.max(A - 2 * p.side, 2 * p.stroke + 40), H = p.height, t = p.stroke, h = t / 2, g = p.slit, s = p.side;
  const ym = h + p.middle * (H - t), k = g / Math.SQRT2, bd = Math.min(Math.max(p.tip, 0), 0.999) * h * Math.SQRT2;
  const lam = Math.min(Math.max(p.corner ?? 1, 0), 1) / 2, xl = s + h, xr = s + w - h;
  const unit = ([x, y]) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const end = (u0, v, o, l) => {
    const O = [u0 + k - h, v + o * h], I = [u0 + k + h, v - o * h], P = [O[0] + l * (I[0] - O[0]), O[1] + l * (I[1] - O[1])];
    const Q = [u0 + k - h + 4 * h * l, v + o * h], dQ = l > 1e-6 ? unit([Q[0] - P[0], Q[1] - P[1]]) : [1, 0], dI = unit([I[0] - P[0], I[1] - P[1]]);
    const lQ = l > 1e-6 ? Math.hypot(Q[0] - P[0], Q[1] - P[1]) : 2 * h, lI = Math.hypot(I[0] - P[0], I[1] - P[1]);
    const tip = bd > 0.5 ? [[P[0] + dQ[0] * Math.min(bd, lQ * 0.9), P[1] + dQ[1] * Math.min(bd, lQ * 0.9)], [P[0] + dI[0] * Math.min(bd, lI * 0.9), P[1] + dI[1] * Math.min(bd, lI * 0.9)]] : [P];
    const pts = [Q, ...tip, I];
    return o > 0 ? pts : pts.reverse();
  };
  const bar = (u0, u1, v, hz, o, c0, c1) => {
    const pts = [...end(u0, v, o, c0 ? lam : 0.5), ...end(-u1, v, o, c1 ? lam : 0.5).map(([u, vv]) => [-u, vv]).reverse()];
    return hz ? pts : pts.map(([u, vv]) => [vv, u]);
  };
  const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const raw = p.ends === "block"
    ? { a: R(s + t + g, H - t, s + w - t - g, H), g: R(s + t + g, ym - h, s + w - t - g, ym + h), d: R(s + t + g, 0, s + w - t - g, t), f: R(s, ym + g / 2, s + t, H), e: R(s, 0, s + t, ym - g / 2), b: R(s + w - t, ym + g / 2, s + w, H), c: R(s + w - t, 0, s + w, ym - g / 2) }
    : { a: bar(xl, xr, H - h, true, 1, true, true), g: bar(xl, xr, ym, true, 1, false, false), d: bar(xl, xr, h, true, -1, true, true), f: bar(ym, H - h, xl, false, -1, false, true), e: bar(h, ym, xl, false, -1, true, false), b: bar(ym, H - h, xr, false, 1, false, true), c: bar(h, ym, xr, false, 1, true, false) };
  const tan = Math.tan((p.slant * Math.PI) / 180), r = p.dot / 2, cx = C / 2, d = p.spread * (H / 2 - h);
  const dot = (cy) => p.dotShape === "diamond" ? [[cx, cy - r * Math.SQRT2], [cx + r * Math.SQRT2, cy], [cx, cy + r * Math.SQRT2], [cx - r * Math.SQRT2, cy]] : R(cx - r, cy - r, cx + r, cy + r);
  const fix = (poly) => poly.map(([x, y]) => [Math.round(x + (y - H / 2) * tan), Math.round(y)]).filter((pt, i, q) => pt[0] !== q[(i + 1) % q.length][0] || pt[1] !== q[(i + 1) % q.length][1]);
  return { A, C, H, seg: Object.fromEntries([...SEGS].map((c) => [c, fix(raw[c])])), colon: [dot(ym - d), dot(ym + d)].map(fix) };
}

const pathOf = (polys, H, x0) => polys.map((q) => "M" + q.map(([x, y]) => `${x + x0} ${H - y}`).join("L") + "Z").join("");

export function digitsSVG(pattern = "00:00:00", { cls = "digits", p = settings, lit: lighted = true } = {}) {
  const G = geometry(p); let x = 0, body = "";
  for (const ch of pattern) {
    if (ch === ":") { body += `<path class="sg${lighted ? " on" : ""}" data-colon d="${pathOf(G.colon, G.H, Math.round(x))}"/>`; x += G.C; continue; }
    const lit = litOf(p, +ch);
    body += `<g data-cell>${[...SEGS].map((s) => `<path class="sg${lighted && lit.includes(s) ? " on" : ""}" data-s="${s}" d="${pathOf([G.seg[s]], G.H, Math.round(x))}"/>`).join("")}</g>`;
    x += G.A;
  }
  const lits = Array.from({ length: 10 }, (_, d) => litOf(p, d)).join(" ");
  return `<svg class="${cls}" viewBox="0 0 ${Math.round(x)} ${G.H}" aria-hidden="true" focusable="false" data-lit="${lits}">${body}</svg>`;
}
