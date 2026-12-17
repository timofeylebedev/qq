// Magazine page-curl WebGL transition for New Arrivals (spread from L, single page below).
import { gpuContext } from "site-kit/runtime/gpu.js";
import { clamp } from "./util.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const FORCE_GL = /[?&]qqgl=1/.test(location.search);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DPR = () => Math.min(devicePixelRatio || 1, 2);
const idle = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 400 }) : setTimeout(f, 40));
const bezier = (x1, y1, x2, y2) => {
  const B = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
  return (x) => { let lo = 0, hi = 1; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; B(m, x1, x2) < x ? (lo = m) : (hi = m); } return B((lo + hi) / 2, y1, y2); };
};

const P = { dur: 900, give: 1, x1: 0.55, y1: 0, x2: 0.3, y2: 1, self: 0.4, gloss: 0.2, sharp: 60, cast: 0.7, depth: 1.5, calm: 1, hs: 0.8, he: 0.6, turn: 0.6, perspective: 2400 };
const JUMP = { gap: 110, k2: 0.8, k3: 0.7, k4: 0.6 }, EASE = bezier(P.x1, P.y1, P.x2, P.y2), OUT = bezier(0.16, 1, 0.3, 1);
const fold = (q) => (q > 1 ? 2 - q : q < 0 ? -q : q);
const bendAt = (q) => { const w = Math.pow(q, Math.log(0.5) / Math.log(P.turn)), b = P.give * (w < 0.5 ? P.hs : P.he) * Math.sin(2 * Math.PI * w); return [clamp(Math.PI * q - b / 2, 0, Math.PI), b]; };
const sheetAt = (base, D, t) => { const h = D * t / 2, s = Math.abs(h) < 1e-6 ? 1 : Math.sin(h) / h; return [t * Math.cos(base + h) * s, t * Math.sin(base + h) * s]; };

const seenCol = (c) => c && !/rgba\(.*,\s*0\)$/.test(c) && c !== "transparent";
const ASC = new Map(), ascent = (ctx) => ASC.get(ctx.font) ?? ASC.set(ctx.font, ctx.measureText("Ш").fontBoundingBoxAscent ?? ctx.measureText("Ш").actualBoundingBoxAscent).get(ctx.font);
function gradient(ctx, s, x, y, w, h) {
  const parts = s.slice(s.indexOf("(") + 1, s.lastIndexOf(")")).split(/,(?![^(]*\))/).map((t) => t.trim());
  const d = /^to /.test(parts[0]) ? parts.shift() : "";
  const g = d === "to top" ? ctx.createLinearGradient(x, y + h, x, y) : d === "to right" ? ctx.createLinearGradient(x, y, x + w, y) : d === "to left" ? ctx.createLinearGradient(x + w, y, x, y) : ctx.createLinearGradient(x, y, x, y + h);
  parts.forEach((p, k) => { const m = p.match(/^(.*\))\s*([\d.]+)%$/); try { g.addColorStop(m ? clamp(+m[2] / 100, 0, 1) : k / (parts.length - 1), m ? m[1] : p); } catch {} });
  return g;
}
function paintSvg(ctx, svg, x, y, w, h) {
  const vb = svg.viewBox.baseVal; if (!vb?.width) return;
  const kx = w / vb.width, ky = h / vb.height;
  ctx.save(); ctx.translate(x - vb.x * kx, y - vb.y * ky); ctx.scale(kx, ky);
  const walk = (el) => {
    for (const n of el.children) {
      if (n.tagName === "g") { walk(n); continue; }
      const cs = getComputedStyle(n); ctx.beginPath();
      if (n.tagName === "circle") { ctx.arc(+n.getAttribute("cx"), +n.getAttribute("cy"), +n.getAttribute("r"), 0, 2 * Math.PI); if (seenCol(cs.fill) && cs.fill !== "none") { ctx.fillStyle = cs.fill; ctx.fill(); } }
      if (n.tagName === "polyline") { n.getAttribute("points").trim().split(/\s+/).forEach((p, j) => { const [a, b] = p.split(",").map(Number); j ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); if (cs.stroke !== "none") { ctx.lineWidth = parseFloat(cs.strokeWidth) || 1; ctx.strokeStyle = cs.stroke; ctx.stroke(); } }
    }
  };
  walk(svg); ctx.restore();
}
function paintEl(ctx, e, o) {
  const cs = getComputedStyle(e);
  if (cs.display === "none" || e.classList.contains("sr") || (e.getAttribute("aria-hidden") === "true" && e.tagName === "svg" && !e.closest(".taste"))) return;
  const k = ctx.getTransform().a, px = (v) => Math.round(v * k) / k, r = e.getBoundingClientRect();
  const x = px(r.left - o.left), y = px(r.top - o.top), w = px(r.right - o.left) - x, h = px(r.bottom - o.top) - y;
  if (w <= 0 || h <= 0) return;
  const [bt, br, bb, bl] = ["Top", "Right", "Bottom", "Left"].map((s) => (cs[`border${s}Style`] === "none" ? 0 : parseFloat(cs[`border${s}Width`]) || 0));
  const rad = Math.max(0, Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w / 2, h / 2));
  const box = (a, b, c, d, rr) => { ctx.beginPath(); rr > 0 && c > 0 && d > 0 && ctx.roundRect ? ctx.roundRect(a, b, c, d, rr) : ctx.rect(a, b, c, d); };
  if (seenCol(cs.backgroundColor)) { ctx.fillStyle = cs.backgroundColor; box(x, y, w, h, rad); ctx.fill(); }
  if (cs.backgroundImage.startsWith("linear-gradient")) { ctx.fillStyle = gradient(ctx, cs.backgroundImage, x, y, w, h); box(x, y, w, h, rad); ctx.fill(); }
  if (rad && bt) { ctx.strokeStyle = cs.borderTopColor; ctx.lineWidth = bt; box(x + bt / 2, y + bt / 2, w - bt, h - bt, Math.max(0, rad - bt / 2)); ctx.stroke(); }
  else for (const [wd, col, a, b, c, d] of [[bt, cs.borderTopColor, x, y, w, bt], [bb, cs.borderBottomColor, x, y + h - bb, w, bb], [bl, cs.borderLeftColor, x, y, bl, h], [br, cs.borderRightColor, x + w - br, y, br, h]])
    if (wd && seenCol(col)) { ctx.fillStyle = col; ctx.fillRect(a, b, c, d); }
  if (e.tagName === "IMG") {
    if (!e.naturalWidth) return;
    const s = Math.max(w / e.naturalWidth, h / e.naturalHeight), dw = e.naturalWidth * s, dh = e.naturalHeight * s;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.globalAlpha = parseFloat(cs.opacity) || 1;
    ctx.drawImage(e, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); ctx.restore(); return;
  }
  if (e.tagName === "svg") return e.closest(".taste") ? paintSvg(ctx, e, x, y, w, h) : undefined;
  const pl = parseFloat(cs.paddingLeft), pt = parseFloat(cs.paddingTop), pb = parseFloat(cs.paddingBottom), bf = getComputedStyle(e, "::before");
  if (bf.content !== "none" && bf.content !== "normal" && seenCol(bf.backgroundColor)) {
    const dw = parseFloat(bf.width), dh = parseFloat(bf.height);
    ctx.fillStyle = bf.backgroundColor; box(x + bl + pl, y + bt + pt + (h - bt - bb - pt - pb - dh) / 2, dw, dh, Math.max(0, Math.min(dw, dh) / 2)); ctx.fill();
  }
  const clip = cs.overflow !== "visible", clamped = cs.webkitLineClamp && cs.webkitLineClamp !== "none" && e.scrollHeight > e.clientHeight + 1;
  if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(x + bl, y + bt, w - bl - br, h - bt - bb); ctx.clip(); }
  for (const n of e.childNodes) {
    if (n.nodeType === 1) { paintEl(ctx, n, o); continue; }
    if (n.nodeType !== 3 || !n.data.trim()) continue;
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; ctx.fillStyle = cs.color; ctx.textBaseline = "alphabetic";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    const asc = ascent(ctx), s = n.data, rg = document.createRange(), up = cs.textTransform === "uppercase";
    let ls = [];
    for (let j = 0; j < s.length; j++) if (!/\s/.test(s[j])) {
      rg.setStart(n, j); rg.setEnd(n, j + 1); const gr = rg.getClientRects()[0];
      if (gr?.width) ls.push({ c: up ? s[j].toUpperCase() : s[j], x: gr.left - o.left, y: gr.top - o.top, r: gr.right - o.left, b: gr.bottom - o.top });
    }
    if (clamped) {
      const bottom = y + bt + e.clientHeight + 0.5, ell = ctx.measureText("…").width, right = x + w - br - parseFloat(cs.paddingRight);
      ls = ls.filter((l) => l.b <= bottom);
      const top = Math.max(...ls.map((l) => l.y));
      while (ls.length && Math.abs(ls.at(-1).y - top) < 1 && ls.at(-1).r + ell > right + 0.5) ls.pop();
      if (ls.length) ctx.fillText("…", ls.at(-1).r, top + asc);
    }
    for (const l of ls) ctx.fillText(l.c, l.x, l.y + asc);
  }
  if (clip) ctx.restore();
}
function paintPart(el, dpr) {
  const o = el.getBoundingClientRect();
  if (!o.width || !o.height || [...el.querySelectorAll("img")].some((im) => !im.complete || !im.naturalWidth)) return null;
  const cv = document.createElement("canvas"); cv.width = Math.ceil(o.width * dpr); cv.height = Math.ceil(o.height * dpr);
  cv.fill = [(o.width * dpr) / cv.width, (o.height * dpr) / cv.height];
  const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr); paintEl(ctx, el, o); return cv;
}

function makeGL(host) {
  const cv = document.createElement("canvas"); cv.className = "curl-sheet"; cv.setAttribute("aria-hidden", "true");
  const opt = { antialias: false, depth: false, stencil: false, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" };
  const gl = gpuContext(cv, "webgl2", opt, { force: FORCE_GL }) || gpuContext(cv, "webgl", opt, { force: FORCE_GL });
  if (!gl) return null;
  const v2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  let dead = false, view = null;
  cv.addEventListener("webglcontextlost", () => { dead = true; });
  const program = (vs, fs) => {
    const p = gl.createProgram(), u = {};
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return { p, u: (n) => u[n] ?? (u[n] = gl.getUniformLocation(p, n)) };
  };
  const PROJECT = `uniform vec2 uView,uOff;uniform vec3 uEye;vec4 project(vec3 P){float w=(uEye.z-P.z)/uEye.z;vec2 S=uEye.xy+(P.xy-uEye.xy)/w;vec2 c=(S-uOff)/uView*2.0-1.0;return vec4(c.x*w,-c.y*w,0.0,w);}`;
  let sheet, shade;
  try {
    sheet = program(`precision highp float;attribute vec2 a;uniform float uW,uH,uHinge,uSgn,uBase,uBend,uDpr;varying vec3 vP;varying vec2 vT;varying float vPhi,vS;${PROJECT}
      void main(){float t=a.x,h=0.5*uBend*t,sc=abs(h)<1e-3?1.0:sin(h)/h;vec2 s=t*sc*vec2(cos(uBase+h),sin(uBase+h));
      vec3 P=vec3(uHinge+uSgn*uW*s.x,a.y*uH,uW*s.y);vP=P;vT=a;vPhi=uBase+uBend*t;vS=uDpr*uEye.z/(uEye.z-P.z);gl_Position=project(P);}`,
      `precision highp float;uniform sampler2D uF,uB;uniform vec2 uFF,uBF;uniform float uSgn,uBlank,uLift,uH,uSelf,uGloss,uSharp;uniform vec3 uEye,uBlankCol;varying vec3 vP;varying vec2 vT;varying float vPhi,vS;const vec3 L=vec3(-0.3283,-0.4221,0.9381);
      void main(){vec3 n=vec3(-uSgn*sin(vPhi),0.0,cos(vPhi)),V=normalize(uEye-vP);bool front=dot(n,V)>0.0;vec3 N=front?n:-n;float tf=uSgn>0.0?vT.x:1.0-vT.x;
      vec3 c=front?texture2D(uF,vec2(tf,vT.y)*uFF).rgb:(uBlank>0.5?uBlankCol:texture2D(uB,vec2(1.0-tf,vT.y)*uBF).rgb);
      c*=1.0-uSelf*clamp(1.0-dot(N,L)/L.z,0.0,1.0);c+=uGloss*uLift*pow(max(dot(N,normalize(L+V)),0.0),uSharp);
      float edge=clamp(min(vT.y,1.0-vT.y)*uH*vS+0.5,0.0,1.0);gl_FragColor=vec4(min(c,1.0)*edge,edge);}`);
    shade = program(`precision highp float;attribute vec2 a;uniform vec2 uRect;varying float vX;${PROJECT}void main(){vec3 P=vec3(a*uRect,0.0);vX=P.x;gl_Position=project(P);}`,
      `precision highp float;uniform float uHinge,uW,uL,uR;varying float vX;void main(){float d=abs(vX-uHinge)/uW;float g=d<0.35?mix(0.55,0.18,d/0.35):mix(0.18,0.0,clamp((d-0.35)/0.35,0.0,1.0));gl_FragColor=vec4(0.0,0.0,0.0,(vX<uHinge?uL:uR)*g);}`);
  } catch { return null; }
  const COLS = 128, mesh = new Float32Array((COLS + 1) * 4);
  for (let c = 0; c <= COLS; c++) mesh.set([c / COLS, 0, c / COLS, 1], c * 4);
  const buf = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
  const meshB = buf(mesh), quadB = buf(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  gl.enableVertexAttribArray(0);
  const set1f = (pr, map) => { for (const [k, v] of Object.entries(map)) gl.uniform1f(pr.u(k), v); };
  return {
    cv, get ok() { return !dead && !gl.isContextLost(); }, drop: (t) => gl.deleteTexture(t),
    park() { if (cv.width > 1) cv.width = cv.height = 1; },
    tex(src) {
      const t = gl.createTexture(); t.fill = src.fill || [1, 1]; gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (v2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      return t;
    },
    fit(SW, SH, d, hinge, W) {
      const s = d / (d - W), cx = SW / 2, cy = SH / 2, dpr = DPR(), sl = host.getBoundingClientRect().left, vw = document.documentElement.clientWidth;
      const x0 = Math.max(Math.floor(Math.min(0, cx + (hinge - W - cx) * s)) - 2, Math.floor(-sl)), x1 = Math.min(Math.ceil(Math.max(SW, cx + (hinge + W - cx) * s)) + 2, Math.ceil(vw - sl));
      const y0 = Math.floor(cy - cy * s) - 2, y1 = Math.ceil(cy + cy * s) + 2;
      view = { x0, y0, w: x1 - x0, h: y1 - y0 };
      const bw = Math.round(view.w * dpr), bh = Math.round(view.h * dpr);
      if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
      Object.assign(cv.style, { left: x0 + "px", top: y0 + "px", width: view.w + "px", height: view.h + "px" });
    },
    frame(f) {
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      const use = (pr) => { gl.useProgram(pr.p); gl.uniform2f(pr.u("uView"), view.w, view.h); gl.uniform2f(pr.u("uOff"), view.x0, view.y0); gl.uniform3f(pr.u("uEye"), f.SW / 2, f.SH / 2, f.d); };
      use(shade); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(shade.u("uRect"), f.SW, f.SH); set1f(shade, { uHinge: f.hinge, uW: f.W, uL: f.shL, uR: f.shR });
      gl.bindBuffer(gl.ARRAY_BUFFER, quadB); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      if (f.shL + f.shR > 0.002) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      use(sheet); set1f(sheet, { uW: f.W, uH: f.SH, uHinge: f.hinge, uSgn: f.sgn, uSelf: P.self, uGloss: P.gloss, uSharp: P.sharp, uDpr: cv.width / view.w });
      gl.uniform3f(sheet.u("uBlankCol"), 246 / 255, 246 / 255, 246 / 255); gl.uniform1i(sheet.u("uF"), 0); gl.uniform1i(sheet.u("uB"), 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, meshB); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (const o of f.sheets) {
        set1f(sheet, { uBase: o.base, uBend: o.bend, uLift: o.lift, uBlank: o.B ? 0 : 1 });
        gl.uniform3f(sheet.u("uEye"), f.SW / 2, f.SH / 2, o.eye ?? f.d);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.F); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, o.B || o.F);
        gl.uniform2fv(sheet.u("uFF"), o.F.fill); gl.uniform2fv(sheet.u("uBF"), (o.B || o.F).fill);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, (COLS + 1) * 2);
      }
    }
  };
}

export function initCurl() { for (const stage of document.querySelectorAll("[data-curl]")) magazine(stage); }

function magazine(stage) {
  const name = stage.dataset.curl, slides = [...stage.querySelectorAll("[data-slide]")], N = slides.length;
  if (N < 2) return;
  const prevB = document.querySelector(`[data-prev="${name}"]`), nextB = document.querySelector(`[data-next="${name}"]`);
  const dots = [...(stage.closest("section")?.querySelectorAll("[data-go]") || [])], S = { i: 0, busy: false, run: null };
  const GL = makeGL(stage); if (GL) stage.append(GL.cv);
  const spread = () => slides[0].querySelector(".featured__media").getBoundingClientRect().left > slides[0].getBoundingClientRect().left + 1;
  const part = (i, at) => (at === "f" ? slides[i] : slides[i].querySelector(at === "l" ? ".featured__text" : ".featured__media"));
  const size = () => { const r = stage.getBoundingClientRect(); return [r.width, r.height]; };
  const faces = (from, to, dir, sgl) => (sgl ? [[dir > 0 ? from : to, "f"]] : dir > 0 ? [[from, "r"], [to, "l"]] : [[from, "l"], [to, "r"]]);
  const unders = (from, to, dir, sgl) => (sgl ? [[dir > 0 ? to : from, "f"]] : [[dir > 0 ? from : to, "l"], [dir > 0 ? to : from, "r"]]);
  const images = (i) => Promise.all([...slides[i].querySelectorAll("img")].map((im) => { im.loading = "eager"; return im.decode().catch(() => {}); }));
  const TEX = new Map(); let ready = false;
  document.fonts.ready.then(() => { ready = true; warm(); });

  function face(i, at) {
    const key = [i, at, ...size().map((v) => v.toFixed(2)), DPR()].join("|"), hit = TEX.get(key);
    if (hit) { TEX.delete(key); TEX.set(key, hit); return hit; }
    let cv = null; try { cv = paintPart(part(i, at), DPR()); } catch {}
    if (!cv) return null;
    const t = GL.tex(cv); TEX.set(key, t);
    while (TEX.size > 6) { const [k, o] = TEX.entries().next().value; TEX.delete(k); GL.drop(o); }
    return t;
  }
  function warm() {
    if (!GL || !ready || S.run) return;
    const i = S.i, sgl = !spread(), jobs = [1, -1].filter((d) => i + d >= 0 && i + d < N).flatMap((d) => faces(i, i + d, d, sgl));
    const next = async () => { if (S.run || S.i !== i || !GL.ok || !jobs.length) return; const j = jobs.shift(); await images(j[0]); if (!S.run && S.i === i) { face(...j); idle(next); } };
    idle(next);
  }
  function rest(i) {
    S.i = i; delete stage.dataset.turning;
    for (const e of stage.querySelectorAll("[data-part]")) { e.removeAttribute("data-part"); e.style.opacity = e.style.zIndex = e.style.visibility = ""; }
    slides.forEach((s, k) => { s.toggleAttribute("data-off", k !== i); s.inert = k !== i; });
    GL?.park(); dots.forEach((d, k) => d.setAttribute("aria-current", String(k === i)));
    prevB?.setAttribute("aria-disabled", String(i === 0)); nextB?.setAttribute("aria-disabled", String(i === N - 1));
    warm();
  }
  const jumpTimes = (n) => { const D = P.dur * (n > 1 ? JUMP["k" + Math.min(n, 4)] : 1), gap = n > 1 ? JUMP.gap : 0; return { D, gap, T: D + (n - 1) * gap }; };

  function curlGL(from, to, dir) {
    if (!GL?.ok || !ready) return null;
    const sgl = !spread(), fwd = dir > 0, n = Math.abs(to - from);
    const specs = Array.from({ length: n }, (_, k) => faces(from + dir * k, from + dir * (k + 1), dir, sgl));
    const tex = specs.map((sp) => sp.map((j) => face(...j)));
    if (tex.some(([F, B = null]) => !F || (!sgl && !B))) return null;
    stage.dataset.turning = ""; const under = {};
    for (const [i, at] of unders(from, to, dir, sgl)) { const e = part(i, at); e.dataset.part = "show"; e.style.zIndex = "1"; under[at] = e; }
    const showP = ([i, at]) => { const e = part(i, at); e.dataset.part = "show"; e.style.zIndex = "2"; return e; };
    const s0 = !sgl || fwd ? specs[0][0] : null, s1 = !sgl ? specs[n - 1][1] : !fwd ? [to, "f"] : null;
    const first = s0 && showP(s0), last = s1 && showP(s1);
    const [SW, SH] = size(), W = sgl ? SW : SW / 2, hinge = sgl ? 0 : W, sgn = fwd || sgl ? 1 : -1, d = Math.max(P.perspective * P.depth, 1.5 * W);
    GL.fit(SW, SH, d, hinge, W);
    const eyeAt = (q) => d / Math.max(Math.pow(Math.sin(q * Math.PI), 2 * P.calm), 1e-4);
    const corner = (q) => { const [b, D] = bendAt(q), [x, z] = sheetAt(b, D, 1), e = eyeAt(q), k = e / (e - W * z); return [SW / 2 + (hinge + sgn * W * x - SW / 2) * k, SH / 2 - (SH / 2) * k]; };
    const qOf = (p) => fold(sgl && !fwd ? 1 - p : p), c0 = corner(qOf(0)), c1 = corner(qOf(1));
    return (p) => {
      let shL = 0, shR = 0;
      const ps = n === 1 ? [p] : Array.from({ length: n }, (_, k) => EASE(clamp((p * S.jt.T - k * S.jt.gap) / S.jt.D, 0, 1)));
      const sheets = ps.map((e, k) => {
        const q = qOf(e), [base, bend] = bendAt(q), lift = Math.sin(q * Math.PI);
        if (sgl) shR = Math.max(shR, (P.cast * 6 / 7) * lift * (1 - q * 0.6));
        else { const ea = P.cast * lift * smooth(0.62, 0.48, q), la = P.cast * lift * smooth(0.48, 0.62, q); shL = Math.max(shL, fwd ? la : ea); shR = Math.max(shR, fwd ? ea : la); }
        return { q, base, bend, lift, eye: eyeAt(q), s: sgl && !fwd ? n - k : k + 1, F: tex[k][0], B: tex[k][1] || null };
      });
      const mid = (o) => o.base + o.bend * 0.5, up = (o) => Math.abs(mid(o) - Math.PI / 2);
      GL.frame({ SW, SH, d, W, hinge, sgn, shL, shR, sheets: [...sheets].sort((a, b) => up(b) - up(a) || (mid(a) < Math.PI / 2 ? b.s - a.s : a.s - b.s)) });
      const o0 = first ? 1 - smooth(0, 0.5, Math.hypot(corner(sheets[0].q)[0] - c0[0], corner(sheets[0].q)[1] - c0[1])) : 0;
      const o1 = last ? 1 - smooth(0, 0.5, Math.hypot(corner(sheets[n - 1].q)[0] - c1[0], corner(sheets[n - 1].q)[1] - c1[1])) : 0;
      if (first) first.style.opacity = o0; if (last) last.style.opacity = o1;
      GL.cv.style.visibility = o0 >= 1 || o1 >= 1 ? "hidden" : "";
      for (const k in under) under[k].style.visibility = (o0 >= 1 && s0[1] === k) || (o1 >= 1 && s1[1] === k) ? "hidden" : "";
    };
  }
  const begin = (to, dir) => { const render = curlGL(S.i, to, dir); if (!render) return false; S.run = { from: S.i, to, dir, render, p: 0 }; render(0); return true; };
  function tween(p0, p1, ms, ez, done) {
    const t0 = performance.now(), r = S.run; S.busy = true;
    const step = (now) => { const t = ms ? Math.min(1, (now - t0) / ms) : 1; r.p = p0 + (p1 - p0) * ez(t); r.render(r.p); t < 1 ? requestAnimationFrame(step) : ((S.busy = false), done()); };
    requestAnimationFrame(step);
  }
  async function go(to) {
    if (S.busy || S.run || to === S.i || to < 0 || to >= N) return;
    const dir = to > S.i ? 1 : -1, n = Math.abs(to - S.i);
    if (reduced.matches || !GL) return rest(to);
    S.busy = true;
    await Promise.race([Promise.all(Array.from({ length: n + 1 }, (_, k) => images(S.i + dir * k))), new Promise((ok) => setTimeout(ok, 400))]);
    S.busy = false; S.jt = jumpTimes(n);
    if (!begin(to, dir)) return rest(to);
    tween(0, 1, S.jt.T, n > 1 ? (x) => x : EASE, () => { const t = S.run.to; S.run = null; rest(t); });
  }

  let drag = null, dragged = false;
  stage.addEventListener("pointerdown", (e) => { dragged = false; if (!S.busy && !S.run && e.button <= 0) drag = { x: e.clientX, y: e.clientY, id: e.pointerId, started: false, t: performance.now(), vx: 0, lx: e.clientX }; });
  stage.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.started) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) { if (Math.abs(dy) > 10) drag = null; return; }
      const dir = dx < 0 ? 1 : -1, to = S.i + dir;
      Object.assign(drag, { started: true, edge: to < 0 || to >= N, dir, x0: e.clientX }); dragged = true;
      stage.setPointerCapture?.(e.pointerId); stage.dataset.dragging = "";
      drag.plain = !drag.edge && (reduced.matches || !(S.jt = jumpTimes(1), begin(to, dir)));
    }
    if (drag.plain) { drag.r = clamp((-(e.clientX - drag.x0) * drag.dir) / (stage.clientWidth * 0.8), 0, 1); return; }
    if (drag.edge) { const s = slides[S.i]; s.style.transition = "none"; s.style.transform = `translateX(${Math.tanh(dx / 300) * 24}px)`; return; }
    const now = performance.now();
    drag.vx = 0.7 * drag.vx + 0.3 * ((e.clientX - drag.lx) / Math.max(1, now - drag.t)); drag.lx = e.clientX; drag.t = now;
    drag.r = clamp((-(e.clientX - drag.x0) * drag.dir) / (stage.clientWidth * (spread() ? 0.6 : 0.8)), 0, 1);
    S.run.p = (drag.r < 0.1 ? (drag.r * drag.r) / 0.2 : drag.r - 0.05) / 0.95; S.run.render(S.run.p);
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; delete stage.dataset.dragging;
    if (d.started && d.edge) { const s = slides[S.i]; s.style.transition = "transform var(--t-out) var(--ease-out)"; s.style.transform = ""; return; }
    if (d.started && d.plain) { if ((d.r || 0) > 0.15) rest(S.i + d.dir); return; }
    if (!d.started || !S.run) return;
    const p = S.run.p, finish = (d.r || 0) > 0.33 || (-d.vx * d.dir > 0.45 && (d.r || 0) > 0.05);
    tween(p, finish ? 1 : 0, P.dur * (finish ? Math.max(0.35, 1 - p) : Math.max(0.3, p)), OUT, () => { const t = finish ? S.run.to : S.run.from; S.run = null; rest(t); });
  };
  stage.addEventListener("pointerup", release); stage.addEventListener("pointercancel", release);
  stage.addEventListener("dragstart", (e) => e.preventDefault());
  stage.addEventListener("click", (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } dragged = false; }, true);
  prevB?.addEventListener("click", () => prevB.getAttribute("aria-disabled") === "true" || go(S.i - 1));
  nextB?.addEventListener("click", () => nextB.getAttribute("aria-disabled") === "true" || go(S.i + 1));
  dots.forEach((b) => b.addEventListener("click", () => go(+b.dataset.go)));
  new ResizeObserver(() => { if (!S.run) { for (const t of TEX.values()) GL?.drop(t); TEX.clear(); warm(); } }).observe(stage);
  rest(0);
}
