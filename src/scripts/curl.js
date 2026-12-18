// Magazine page-curl WebGL transition for New Arrivals (spread from L, single page below).
import { gpuContext } from "site-kit/runtime/gpu.js";
import { $, $$, reducedMotion } from "./dom.js";
import { clamp } from "./util.js";

const FORCE_GL = /[?&]qqgl=1/.test(location.search);
const DPR = () => Math.min(devicePixelRatio || 1, 2);
const scheduleIdle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 40));

const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

function cubicBezier(x1, y1, x2, y2) {
  const sample = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
  return (x) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (sample(mid, x1, x2) < x) lo = mid;
      else hi = mid;
    }
    return sample((lo + hi) / 2, y1, y2);
  };
}

const CURL = {
  dur: 900,
  give: 1,
  x1: 0.55,
  y1: 0,
  x2: 0.3,
  y2: 1,
  self: 0.4,
  gloss: 0.2,
  sharp: 60,
  cast: 0.7,
  depth: 1.5,
  calm: 1,
  hs: 0.8,
  he: 0.6,
  turn: 0.6,
  perspective: 2400
};

const JUMP = { gap: 110, k2: 0.8, k3: 0.7, k4: 0.6 };
const EASE_TURN = cubicBezier(CURL.x1, CURL.y1, CURL.x2, CURL.y2);
const EASE_RELEASE = cubicBezier(0.16, 1, 0.3, 1);

const foldProgress = (q) => (q > 1 ? 2 - q : q < 0 ? -q : q);

function bendAt(q) {
  const warped = Math.pow(q, Math.log(0.5) / Math.log(CURL.turn));
  const bend = CURL.give * (warped < 0.5 ? CURL.hs : CURL.he) * Math.sin(2 * Math.PI * warped);
  return [clamp(Math.PI * q - bend / 2, 0, Math.PI), bend];
}

function sheetPoint(base, bend, t) {
  const half = (bend * t) / 2;
  const sinc = Math.abs(half) < 1e-6 ? 1 : Math.sin(half) / half;
  return [t * Math.cos(base + half) * sinc, t * Math.sin(base + half) * sinc];
}

const isVisibleColor = (color) => color && !/rgba\(.*,\s*0\)$/.test(color) && color !== "transparent";

const ASCENT_CACHE = new Map();
function fontAscent(ctx) {
  let val = ASCENT_CACHE.get(ctx.font);
  if (val == null) {
    if (ASCENT_CACHE.size > 64) ASCENT_CACHE.clear();
    const metrics = ctx.measureText("Ш");
    val = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent;
    ASCENT_CACHE.set(ctx.font, val);
  }
  return val;
}

function parseLinearGradient(ctx, raw, x, y, w, h) {
  const parts = raw
    .slice(raw.indexOf("(") + 1, raw.lastIndexOf(")"))
    .split(/,(?![^(]*\))/)
    .map((part) => part.trim());
  const dir = /^to /.test(parts[0]) ? parts.shift() : "";
  const grad =
    dir === "to top"
      ? ctx.createLinearGradient(x, y + h, x, y)
      : dir === "to right"
        ? ctx.createLinearGradient(x, y, x + w, y)
        : dir === "to left"
          ? ctx.createLinearGradient(x + w, y, x, y)
          : ctx.createLinearGradient(x, y, x, y + h);

  parts.forEach((stop, idx) => {
    const match = stop.match(/^(.*\))\s*([\d.]+)%$/);
    const offset = match ? clamp(Number(match[2]) / 100, 0, 1) : parts.length > 1 ? idx / (parts.length - 1) : 0;
    try {
      grad.addColorStop(offset, match ? match[1] : stop);
    } catch {
      // Ignore unrecognized CSS gradient stop syntax.
    }
  });
  return grad;
}

function paintTasteSvg(ctx, svg, x, y, w, h) {
  const vb = svg.viewBox.baseVal;
  if (!vb?.width) return;
  const kx = w / vb.width;
  const ky = h / vb.height;

  ctx.save();
  ctx.translate(x - vb.x * kx, y - vb.y * ky);
  ctx.scale(kx, ky);
  const drawNode = (parent) => {
    for (const node of parent.children) {
      if (node.tagName === "g") {
        drawNode(node);
        continue;
      }
      const cs = getComputedStyle(node);
      ctx.beginPath();
      if (node.tagName === "circle") {
        ctx.arc(Number(node.getAttribute("cx")), Number(node.getAttribute("cy")), Number(node.getAttribute("r")), 0, 2 * Math.PI);
        if (isVisibleColor(cs.fill) && cs.fill !== "none") {
          ctx.fillStyle = cs.fill;
          ctx.fill();
        }
      } else if (node.tagName === "polyline") {
        node
          .getAttribute("points")
          .trim()
          .split(/\s+/)
          .forEach((pt, idx) => {
            const [px, py] = pt.split(",").map(Number);
            if (idx) ctx.lineTo(px, py);
            else ctx.moveTo(px, py);
          });
        if (cs.stroke !== "none") {
          ctx.lineWidth = parseFloat(cs.strokeWidth) || 1;
          ctx.strokeStyle = cs.stroke;
          ctx.stroke();
        }
      }
    }
  };
  drawNode(svg);
  ctx.restore();
}

function paintElement(ctx, el, origin) {
  const cs = getComputedStyle(el);
  if (
    cs.display === "none" ||
    el.classList.contains("sr") ||
    (el.getAttribute("aria-hidden") === "true" && el.tagName === "svg" && !el.closest(".taste"))
  ) {
    return;
  }

  const scale = ctx.getTransform().a;
  const snap = (v) => Math.round(v * scale) / scale;
  const rect = el.getBoundingClientRect();
  const x = snap(rect.left - origin.left);
  const y = snap(rect.top - origin.top);
  const w = snap(rect.right - origin.left) - x;
  const h = snap(rect.bottom - origin.top) - y;
  if (w <= 0 || h <= 0) return;

  const [bt, br, bb, bl] = ["Top", "Right", "Bottom", "Left"].map((side) =>
    cs[`border${side}Style`] === "none" ? 0 : parseFloat(cs[`border${side}Width`]) || 0
  );
  const radius = Math.max(0, Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w / 2, h / 2));

  const traceBox = (bx, by, bw, bh, rad) => {
    ctx.beginPath();
    if (rad > 0 && bw > 0 && bh > 0 && ctx.roundRect) ctx.roundRect(bx, by, bw, bh, rad);
    else ctx.rect(bx, by, bw, bh);
  };

  if (isVisibleColor(cs.backgroundColor)) {
    ctx.fillStyle = cs.backgroundColor;
    traceBox(x, y, w, h, radius);
    ctx.fill();
  }
  if (cs.backgroundImage.startsWith("linear-gradient")) {
    ctx.fillStyle = parseLinearGradient(ctx, cs.backgroundImage, x, y, w, h);
    traceBox(x, y, w, h, radius);
    ctx.fill();
  }
  if (radius && bt) {
    ctx.strokeStyle = cs.borderTopColor;
    ctx.lineWidth = bt;
    traceBox(x + bt / 2, y + bt / 2, w - bt, h - bt, Math.max(0, radius - bt / 2));
    ctx.stroke();
  } else {
    const borders = [
      [bt, cs.borderTopColor, x, y, w, bt],
      [bb, cs.borderBottomColor, x, y + h - bb, w, bb],
      [bl, cs.borderLeftColor, x, y, bl, h],
      [br, cs.borderRightColor, x + w - br, y, br, h]
    ];
    for (const [width, color, bx, by, bw, bh] of borders) {
      if (width && isVisibleColor(color)) {
        ctx.fillStyle = color;
        ctx.fillRect(bx, by, bw, bh);
      }
    }
  }

  if (el.tagName === "IMG") {
    if (!el.naturalWidth) return;
    const cover = Math.max(w / el.naturalWidth, h / el.naturalHeight);
    const dw = el.naturalWidth * cover;
    const dh = el.naturalHeight * cover;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.globalAlpha = parseFloat(cs.opacity) || 1;
    ctx.drawImage(el, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
    return;
  }

  if (el.tagName === "svg") {
    if (el.closest(".taste")) paintTasteSvg(ctx, el, x, y, w, h);
    return;
  }

  const pl = parseFloat(cs.paddingLeft);
  const pt = parseFloat(cs.paddingTop);
  const pb = parseFloat(cs.paddingBottom);
  const beforeCs = getComputedStyle(el, "::before");
  if (beforeCs.content !== "none" && beforeCs.content !== "normal" && isVisibleColor(beforeCs.backgroundColor)) {
    const dw = parseFloat(beforeCs.width);
    const dh = parseFloat(beforeCs.height);
    ctx.fillStyle = beforeCs.backgroundColor;
    traceBox(x + bl + pl, y + bt + pt + (h - bt - bb - pt - pb - dh) / 2, dw, dh, Math.max(0, Math.min(dw, dh) / 2));
    ctx.fill();
  }

  const shouldClip = cs.overflow !== "visible";
  const isClamped = cs.webkitLineClamp && cs.webkitLineClamp !== "none" && el.scrollHeight > el.clientHeight + 1;
  if (shouldClip) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + bl, y + bt, w - bl - br, h - bt - bb);
    ctx.clip();
  }

  for (const node of el.childNodes) {
    if (node.nodeType === 1) {
      paintElement(ctx, node, origin);
      continue;
    }
    if (node.nodeType !== 3 || !node.data.trim()) continue;

    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    ctx.fillStyle = cs.color;
    ctx.textBaseline = "alphabetic";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    const asc = fontAscent(ctx);
    const text = node.data;
    const range = document.createRange();
    const upper = cs.textTransform === "uppercase";
    let glyphs = [];

    for (let j = 0; j < text.length; j++) {
      if (/\s/.test(text[j])) continue;
      range.setStart(node, j);
      range.setEnd(node, j + 1);
      const gr = range.getClientRects()[0];
      if (gr?.width) {
        glyphs.push({
          ch: upper ? text[j].toUpperCase() : text[j],
          x: gr.left - origin.left,
          y: gr.top - origin.top,
          r: gr.right - origin.left,
          b: gr.bottom - origin.top
        });
      }
    }

    if (isClamped) {
      const bottomLimit = y + bt + el.clientHeight + 0.5;
      const ellipsisW = ctx.measureText("…").width;
      const rightLimit = x + w - br - parseFloat(cs.paddingRight);
      glyphs = glyphs.filter((g) => g.b <= bottomLimit);
      const lastLineTop = glyphs.length ? Math.max(...glyphs.map((g) => g.y)) : 0;
      while (glyphs.length && Math.abs(glyphs.at(-1).y - lastLineTop) < 1 && glyphs.at(-1).r + ellipsisW > rightLimit + 0.5) {
        glyphs.pop();
      }
      if (glyphs.length) ctx.fillText("…", glyphs.at(-1).r, lastLineTop + asc);
    }

    for (const g of glyphs) ctx.fillText(g.ch, g.x, g.y + asc);
  }

  if (shouldClip) ctx.restore();
}

function rasterizePart(el, dpr) {
  const origin = el.getBoundingClientRect();
  if (!origin.width || !origin.height) return null;
  if ($$("img", el).some((img) => !img.complete || !img.naturalWidth)) return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(origin.width * dpr);
  canvas.height = Math.ceil(origin.height * dpr);
  canvas.fill = [(origin.width * dpr) / canvas.width, (origin.height * dpr) / canvas.height];
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  paintElement(ctx, el, origin);
  return canvas;
}

function createGlRenderer(host, onContextLost) {
  const canvas = document.createElement("canvas");
  canvas.className = "curl-sheet";
  canvas.setAttribute("aria-hidden", "true");

  const opts = {
    antialias: false,
    depth: false,
    stencil: false,
    alpha: true,
    premultipliedAlpha: true,
    powerPreference: "high-performance"
  };
  const gl = gpuContext(canvas, "webgl2", opts, { force: FORCE_GL }) || gpuContext(canvas, "webgl", opts, { force: FORCE_GL });
  if (!gl) return null;

  const isWebGL2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  let lost = false;
  let view = null;

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    onContextLost?.();
  });

  function compileProgram(vsSrc, fsSrc) {
    const program = gl.createProgram();
    const uniforms = {};
    const shaders = [];
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vsSrc],
      [gl.FRAGMENT_SHADER, fsSrc]
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error(log);
      }
      gl.attachShader(program, shader);
      shaders.push(shader);
    }
    gl.bindAttribLocation(program, 0, "a");
    gl.linkProgram(program);
    for (const shader of shaders) {
      gl.detachShader(program, shader);
      gl.deleteShader(shader);
    }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program));
    }
    return { program, u: (name) => uniforms[name] ?? (uniforms[name] = gl.getUniformLocation(program, name)) };
  }

  const PROJECT_GLSL = `uniform vec2 uView,uOff;uniform vec3 uEye;vec4 project(vec3 P){float w=(uEye.z-P.z)/uEye.z;vec2 S=uEye.xy+(P.xy-uEye.xy)/w;vec2 c=(S-uOff)/uView*2.0-1.0;return vec4(c.x*w,-c.y*w,0.0,w);}`;
  let sheetProg;
  let shadeProg;
  try {
    sheetProg = compileProgram(
      `precision highp float;attribute vec2 a;uniform float uW,uH,uHinge,uSgn,uBase,uBend,uDpr;varying vec3 vP;varying vec2 vT;varying float vPhi,vS;${PROJECT_GLSL}
      void main(){float t=a.x,h=0.5*uBend*t,sc=abs(h)<1e-3?1.0:sin(h)/h;vec2 s=t*sc*vec2(cos(uBase+h),sin(uBase+h));
      vec3 P=vec3(uHinge+uSgn*uW*s.x,a.y*uH,uW*s.y);vP=P;vT=a;vPhi=uBase+uBend*t;vS=uDpr*uEye.z/(uEye.z-P.z);gl_Position=project(P);}`,
      `precision highp float;uniform sampler2D uF,uB;uniform vec2 uFF,uBF;uniform float uSgn,uBlank,uLift,uH,uSelf,uGloss,uSharp;uniform vec3 uEye,uBlankCol;varying vec3 vP;varying vec2 vT;varying float vPhi,vS;const vec3 L=vec3(-0.3283,-0.4221,0.9381);
      void main(){vec3 n=vec3(-uSgn*sin(vPhi),0.0,cos(vPhi)),V=normalize(uEye-vP);bool front=dot(n,V)>0.0;vec3 N=front?n:-n;float tf=uSgn>0.0?vT.x:1.0-vT.x;
      vec3 c=front?texture2D(uF,vec2(tf,vT.y)*uFF).rgb:(uBlank>0.5?uBlankCol:texture2D(uB,vec2(1.0-tf,vT.y)*uBF).rgb);
      c*=1.0-uSelf*clamp(1.0-dot(N,L)/L.z,0.0,1.0);c+=uGloss*uLift*pow(max(dot(N,normalize(L+V)),0.0),uSharp);
      float edge=clamp(min(vT.y,1.0-vT.y)*uH*vS+0.5,0.0,1.0);gl_FragColor=vec4(min(c,1.0)*edge,edge);}`
    );
    shadeProg = compileProgram(
      `precision highp float;attribute vec2 a;uniform vec2 uRect;varying float vX;${PROJECT_GLSL}void main(){vec3 P=vec3(a*uRect,0.0);vX=P.x;gl_Position=project(P);}`,
      `precision highp float;uniform float uHinge,uW,uL,uR;varying float vX;void main(){float d=abs(vX-uHinge)/uW;float g=d<0.35?mix(0.55,0.18,d/0.35):mix(0.18,0.0,clamp((d-0.35)/0.35,0.0,1.0));gl_FragColor=vec4(0.0,0.0,0.0,(vX<uHinge?uL:uR)*g);}`
    );
  } catch {
    return null;
  }

  const COLS = 128;
  const meshVerts = new Float32Array((COLS + 1) * 4);
  for (let c = 0; c <= COLS; c++) meshVerts.set([c / COLS, 0, c / COLS, 1], c * 4);

  const makeBuffer = (data) => {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buf;
  };
  const meshBuf = makeBuffer(meshVerts);
  const quadBuf = makeBuffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  gl.enableVertexAttribArray(0);

  const set1f = (prog, entries) => {
    for (const [k, v] of Object.entries(entries)) gl.uniform1f(prog.u(k), v);
  };

  return {
    cv: canvas,
    get ok() {
      return !lost && !gl.isContextLost();
    },
    drop: (tex) => gl.deleteTexture(tex),
    park() {
      if (canvas.width > 1) canvas.width = canvas.height = 1;
    },
    tex(src) {
      const tex = gl.createTexture();
      tex.fill = src.fill || [1, 1];
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (isWebGL2) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      }
      if (aniso) {
        gl.texParameterf(
          gl.TEXTURE_2D,
          aniso.TEXTURE_MAX_ANISOTROPY_EXT,
          Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))
        );
      }
      return tex;
    },
    fit(SW, SH, d, hinge, W) {
      const scale = d / (d - W);
      const cx = SW / 2;
      const cy = SH / 2;
      const dpr = DPR();
      const stageLeft = host.getBoundingClientRect().left;
      const vw = document.documentElement.clientWidth;
      const x0 = Math.max(Math.floor(Math.min(0, cx + (hinge - W - cx) * scale)) - 2, Math.floor(-stageLeft));
      const x1 = Math.min(Math.ceil(Math.max(SW, cx + (hinge + W - cx) * scale)) + 2, Math.ceil(vw - stageLeft));
      const y0 = Math.floor(cy - cy * scale) - 2;
      const y1 = Math.ceil(cy + cy * scale) + 2;
      view = { x0, y0, w: x1 - x0, h: y1 - y0 };

      const bw = Math.round(view.w * dpr);
      const bh = Math.round(view.h * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      Object.assign(canvas.style, { left: `${x0}px`, top: `${y0}px`, width: `${view.w}px`, height: `${view.h}px` });
    },
    frame(f) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      const bindCamera = (prog) => {
        gl.useProgram(prog.program);
        gl.uniform2f(prog.u("uView"), view.w, view.h);
        gl.uniform2f(prog.u("uOff"), view.x0, view.y0);
        gl.uniform3f(prog.u("uEye"), f.SW / 2, f.SH / 2, f.d);
      };

      bindCamera(shadeProg);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(shadeProg.u("uRect"), f.SW, f.SH);
      set1f(shadeProg, { uHinge: f.hinge, uW: f.W, uL: f.shL, uR: f.shR });
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      if (f.shL + f.shR > 0.002) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      bindCamera(sheetProg);
      set1f(sheetProg, {
        uW: f.W,
        uH: f.SH,
        uHinge: f.hinge,
        uSgn: f.sgn,
        uSelf: CURL.self,
        uGloss: CURL.gloss,
        uSharp: CURL.sharp,
        uDpr: canvas.width / view.w
      });
      gl.uniform3f(sheetProg.u("uBlankCol"), 246 / 255, 246 / 255, 246 / 255);
      gl.uniform1i(sheetProg.u("uF"), 0);
      gl.uniform1i(sheetProg.u("uB"), 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      for (const s of f.sheets) {
        set1f(sheetProg, { uBase: s.base, uBend: s.bend, uLift: s.lift, uBlank: s.B ? 0 : 1 });
        gl.uniform3f(sheetProg.u("uEye"), f.SW / 2, f.SH / 2, s.eye ?? f.d);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, s.F);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, s.B || s.F);
        gl.uniform2fv(sheetProg.u("uFF"), s.F.fill);
        gl.uniform2fv(sheetProg.u("uBF"), (s.B || s.F).fill);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, (COLS + 1) * 2);
      }
    }
  };
}

export function initCurl() {
  for (const stage of $$("[data-curl]")) {
    mountMagazine(stage);
  }
}

function mountMagazine(stage) {
  const name = stage.dataset.curl;
  const slides = $$("[data-slide]", stage);
  const count = slides.length;
  if (count < 2) return;

  const prevBtn = $(`[data-prev="${CSS.escape(name)}"]`);
  const nextBtn = $(`[data-next="${CSS.escape(name)}"]`);
  const dots = $$(`[data-go]`, stage.closest("section") || document);
  const state = { i: 0, busy: false, run: null, jt: null };
  const texCache = new Map();
  let fontsReady = false;

  const GL = createGlRenderer(stage, () => {
    texCache.clear();
    if (state.run) {
      const target = state.run.to;
      state.run = null;
      state.busy = false;
      restAt(target);
    }
  });
  if (GL) stage.append(GL.cv);

  const isSpread = () =>
    $(".featured__media", slides[0]).getBoundingClientRect().left > slides[0].getBoundingClientRect().left + 1;
  const partEl = (i, side) =>
    side === "f" ? slides[i] : $(side === "l" ? ".featured__text" : ".featured__media", slides[i]);
  const stageSize = () => {
    const r = stage.getBoundingClientRect();
    return [r.width, r.height];
  };
  const sheetFaces = (from, to, dir, single) =>
    single ? [[dir > 0 ? from : to, "f"]] : dir > 0 ? [[from, "r"], [to, "l"]] : [[from, "l"], [to, "r"]];
  const underParts = (from, to, dir, single) =>
    single ? [[dir > 0 ? to : from, "f"]] : [[dir > 0 ? from : to, "l"], [dir > 0 ? to : from, "r"]];
  const decodeSlideImages = (i) =>
    Promise.all(
      $$("img", slides[i]).map((img) => {
        img.loading = "eager";
        return img.decode().catch(() => {});
      })
    );

  document.fonts.ready.then(() => {
    fontsReady = true;
    warmNeighbours();
  });

  function getFaceTexture(slideIdx, side, pinned = null) {
    const key = [slideIdx, side, ...stageSize().map((v) => v.toFixed(2)), DPR()].join("|");
    const hit = texCache.get(key);
    if (hit) {
      texCache.delete(key);
      texCache.set(key, hit);
      return hit;
    }
    let bitmap = null;
    try {
      bitmap = rasterizePart(partEl(slideIdx, side), DPR());
    } catch {
      bitmap = null;
    }
    if (!bitmap || !GL?.ok) return null;

    const tex = GL.tex(bitmap);
    texCache.set(key, tex);
    const maxCache = Math.max(10, pinned ? pinned.size + 4 : 10);
    if (texCache.size > maxCache) {
      for (const [oldKey, oldTex] of texCache) {
        if (texCache.size <= maxCache) break;
        if (pinned?.has(oldTex)) continue;
        texCache.delete(oldKey);
        GL.drop(oldTex);
      }
    }
    return tex;
  }

  function warmNeighbours() {
    if (!GL || !fontsReady || state.run) return;
    const idx = state.i;
    const single = !isSpread();
    const jobs = [1, -1]
      .filter((dir) => idx + dir >= 0 && idx + dir < count)
      .flatMap((dir) => sheetFaces(idx, idx + dir, dir, single));

    const runNext = async () => {
      if (state.run || state.i !== idx || !GL.ok || !jobs.length) return;
      const job = jobs.shift();
      await decodeSlideImages(job[0]);
      if (!state.run && state.i === idx && GL.ok) {
        getFaceTexture(job[0], job[1]);
        scheduleIdle(runNext);
      }
    };
    scheduleIdle(runNext);
  }

  function restAt(idx) {
    state.i = idx;
    delete stage.dataset.turning;
    for (const el of $$("[data-part]", stage)) {
      el.removeAttribute("data-part");
      el.style.opacity = "";
      el.style.zIndex = "";
      el.style.visibility = "";
    }
    slides.forEach((slide, k) => {
      slide.toggleAttribute("data-off", k !== idx);
      slide.inert = k !== idx;
    });
    GL?.park();
    dots.forEach((dot, k) => dot.setAttribute("aria-current", String(k === idx)));
    prevBtn?.setAttribute("aria-disabled", String(idx === 0));
    nextBtn?.setAttribute("aria-disabled", String(idx === count - 1));
    warmNeighbours();
  }

  const jumpTimings = (sheets) => {
    const D = CURL.dur * (sheets > 1 ? JUMP["k" + Math.min(sheets, 4)] : 1);
    const gap = sheets > 1 ? JUMP.gap : 0;
    return { D, gap, T: D + (sheets - 1) * gap };
  };

  function buildGlRenderer(from, to, dir) {
    if (!GL?.ok || !fontsReady) return null;
    const single = !isSpread();
    const forward = dir > 0;
    const numSheets = Math.abs(to - from);
    const specs = Array.from({ length: numSheets }, (_, k) =>
      sheetFaces(from + dir * k, from + dir * (k + 1), dir, single)
    );

    const pinned = new Set();
    const textures = specs.map((pair) =>
      pair.map(([slideIdx, side]) => {
        const tex = getFaceTexture(slideIdx, side, pinned);
        if (tex) pinned.add(tex);
        return tex;
      })
    );
    if (textures.some(([front, back = null]) => !front || (!single && !back))) return null;

    stage.dataset.turning = "";
    const under = {};
    for (const [slideIdx, side] of underParts(from, to, dir, single)) {
      const el = partEl(slideIdx, side);
      el.dataset.part = "show";
      el.style.zIndex = "1";
      under[side] = el;
    }
    const showOver = ([slideIdx, side]) => {
      const el = partEl(slideIdx, side);
      el.dataset.part = "show";
      el.style.zIndex = "2";
      return el;
    };

    const firstSpec = !single || forward ? specs[0][0] : null;
    const lastSpec = !single ? specs[numSheets - 1][1] : !forward ? [to, "f"] : null;
    const firstEl = firstSpec && showOver(firstSpec);
    const lastEl = lastSpec && showOver(lastSpec);

    const [SW, SH] = stageSize();
    const W = single ? SW : SW / 2;
    const hinge = single ? 0 : W;
    const sgn = forward || single ? 1 : -1;
    const dist = Math.max(CURL.perspective * CURL.depth, 1.5 * W);
    GL.fit(SW, SH, dist, hinge, W);

    const eyeAt = (q) => dist / Math.max(Math.pow(Math.sin(q * Math.PI), 2 * CURL.calm), 1e-4);
    const cornerAt = (q) => {
      const [base, bend] = bendAt(q);
      const [px, pz] = sheetPoint(base, bend, 1);
      const eye = eyeAt(q);
      const proj = eye / (eye - W * pz);
      return [SW / 2 + (hinge + sgn * W * px - SW / 2) * proj, SH / 2 - (SH / 2) * proj];
    };
    const progressToQ = (p) => foldProgress(single && !forward ? 1 - p : p);
    const c0 = cornerAt(progressToQ(0));
    const c1 = cornerAt(progressToQ(1));

    return (p) => {
      if (!GL.ok) return;
      let shL = 0;
      let shR = 0;
      const sheetProgress =
        numSheets === 1
          ? [p]
          : Array.from({ length: numSheets }, (_, k) =>
              EASE_TURN(clamp((p * state.jt.T - k * state.jt.gap) / state.jt.D, 0, 1))
            );

      const sheets = sheetProgress.map((sp, k) => {
        const q = progressToQ(sp);
        const [base, bend] = bendAt(q);
        const lift = Math.sin(q * Math.PI);
        if (single) {
          shR = Math.max(shR, ((CURL.cast * 6) / 7) * lift * (1 - q * 0.6));
        } else {
          const early = CURL.cast * lift * smoothstep(0.62, 0.48, q);
          const late = CURL.cast * lift * smoothstep(0.48, 0.62, q);
          shL = Math.max(shL, forward ? late : early);
          shR = Math.max(shR, forward ? early : late);
        }
        return {
          q,
          base,
          bend,
          lift,
          eye: eyeAt(q),
          order: single && !forward ? numSheets - k : k + 1,
          F: textures[k][0],
          B: textures[k][1] || null
        };
      });

      const midAngle = (s) => s.base + s.bend * 0.5;
      const distFromVertical = (s) => Math.abs(midAngle(s) - Math.PI / 2);
      const sortedSheets = [...sheets].sort(
        (a, b) => distFromVertical(b) - distFromVertical(a) || (midAngle(a) < Math.PI / 2 ? b.order - a.order : a.order - b.order)
      );

      GL.frame({ SW, SH, d: dist, W, hinge, sgn, shL, shR, sheets: sortedSheets });

      const o0 = firstEl
        ? 1 - smoothstep(0, 0.5, Math.hypot(cornerAt(sheets[0].q)[0] - c0[0], cornerAt(sheets[0].q)[1] - c0[1]))
        : 0;
      const o1 = lastEl
        ? 1 - smoothstep(0, 0.5, Math.hypot(cornerAt(sheets[numSheets - 1].q)[0] - c1[0], cornerAt(sheets[numSheets - 1].q)[1] - c1[1]))
        : 0;
      if (firstEl) firstEl.style.opacity = String(o0);
      if (lastEl) lastEl.style.opacity = String(o1);
      GL.cv.style.visibility = o0 >= 1 || o1 >= 1 ? "hidden" : "";
      for (const side in under) {
        const covered = (o0 >= 1 && firstSpec[1] === side) || (o1 >= 1 && lastSpec[1] === side);
        under[side].style.visibility = covered ? "hidden" : "";
      }
    };
  }

  const beginTurn = (to, dir) => {
    const render = buildGlRenderer(state.i, to, dir);
    if (!render) return false;
    state.run = { from: state.i, to, dir, render, p: 0 };
    render(0);
    return true;
  };

  function tweenProgress(p0, p1, durationMs, easing, onDone) {
    const startTime = performance.now();
    const activeRun = state.run;
    state.busy = true;
    const frame = (now) => {
      if (state.run !== activeRun) {
        state.busy = false;
        return;
      }
      const t = durationMs ? Math.min(1, (now - startTime) / durationMs) : 1;
      activeRun.p = p0 + (p1 - p0) * easing(t);
      activeRun.render(activeRun.p);
      if (t < 1) requestAnimationFrame(frame);
      else {
        state.busy = false;
        onDone();
      }
    };
    requestAnimationFrame(frame);
  }

  async function goToSlide(to) {
    if (state.busy || state.run || to === state.i || to < 0 || to >= count) return;
    const dir = to > state.i ? 1 : -1;
    const numSheets = Math.abs(to - state.i);
    if (reducedMotion() || !GL) {
      restAt(to);
      return;
    }
    state.busy = true;
    await Promise.race([
      Promise.all(Array.from({ length: numSheets + 1 }, (_, k) => decodeSlideImages(state.i + dir * k))),
      new Promise((resolve) => setTimeout(resolve, 400))
    ]);
    state.busy = false;
    state.jt = jumpTimings(numSheets);
    if (!beginTurn(to, dir)) {
      restAt(to);
      return;
    }
    tweenProgress(0, 1, state.jt.T, numSheets > 1 ? (x) => x : EASE_TURN, () => {
      const target = state.run.to;
      state.run = null;
      restAt(target);
    });
  }

  let drag = null;
  let suppressNextClick = false;

  stage.addEventListener("pointerdown", (e) => {
    suppressNextClick = false;
    if (!state.busy && !state.run && e.button <= 0) {
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, started: false, t: performance.now(), vx: 0, lx: e.clientX };
    }
  });

  stage.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.started) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) {
        if (Math.abs(dy) > 10) drag = null;
        return;
      }
      const dir = dx < 0 ? 1 : -1;
      const to = state.i + dir;
      Object.assign(drag, { started: true, edge: to < 0 || to >= count, dir, x0: e.clientX });
      suppressNextClick = true;
      stage.setPointerCapture?.(e.pointerId);
      stage.dataset.dragging = "";
      state.jt = jumpTimings(1);
      drag.plain = !drag.edge && (reducedMotion() || !beginTurn(to, dir));
    }

    if (drag.plain) {
      drag.r = clamp((-(e.clientX - drag.x0) * drag.dir) / (stage.clientWidth * 0.8), 0, 1);
      return;
    }
    if (drag.edge) {
      const slide = slides[state.i];
      slide.style.transition = "none";
      slide.style.transform = `translateX(${Math.tanh(dx / 300) * 24}px)`;
      return;
    }
    const now = performance.now();
    drag.vx = 0.7 * drag.vx + 0.3 * ((e.clientX - drag.lx) / Math.max(1, now - drag.t));
    drag.lx = e.clientX;
    drag.t = now;
    drag.r = clamp((-(e.clientX - drag.x0) * drag.dir) / (stage.clientWidth * (isSpread() ? 0.6 : 0.8)), 0, 1);
    state.run.p = (drag.r < 0.1 ? (drag.r * drag.r) / 0.2 : drag.r - 0.05) / 0.95;
    state.run.render(state.run.p);
  });

  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    delete stage.dataset.dragging;
    setTimeout(() => {
      suppressNextClick = false;
    }, 0);

    if (d.started && d.edge) {
      const slide = slides[state.i];
      slide.style.transition = "transform var(--t-out) var(--ease-out)";
      slide.style.transform = "";
      return;
    }
    if (d.started && d.plain) {
      if ((d.r || 0) > 0.15) restAt(state.i + d.dir);
      return;
    }
    if (!d.started || !state.run) return;
    const p = state.run.p;
    const finish = (d.r || 0) > 0.33 || (-d.vx * d.dir > 0.45 && (d.r || 0) > 0.05);
    const dur = CURL.dur * (finish ? Math.max(0.35, 1 - p) : Math.max(0.3, p));
    tweenProgress(p, finish ? 1 : 0, dur, EASE_RELEASE, () => {
      const target = finish ? state.run.to : state.run.from;
      state.run = null;
      restAt(target);
    });
  };

  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("dragstart", (e) => e.preventDefault());
  stage.addEventListener(
    "click",
    (e) => {
      if (suppressNextClick) {
        e.preventDefault();
        e.stopPropagation();
        suppressNextClick = false;
      }
    },
    true
  );

  prevBtn?.addEventListener("click", () => {
    if (prevBtn.getAttribute("aria-disabled") !== "true") goToSlide(state.i - 1);
  });
  nextBtn?.addEventListener("click", () => {
    if (nextBtn.getAttribute("aria-disabled") !== "true") goToSlide(state.i + 1);
  });
  for (const dot of dots) dot.addEventListener("click", () => goToSlide(Number(dot.dataset.go)));

  new ResizeObserver(() => {
    if (!state.run && !state.busy) {
      for (const tex of texCache.values()) GL?.drop(tex);
      texCache.clear();
      warmNeighbours();
    }
  }).observe(stage);

  // Review helper documented in CLAUDE.md: hold a turn at progress p (0..1) or release when called without args.
  stage.qqCurl = {
    async hold(to, p = 0.5) {
      if (to == null) {
        const target = state.run ? state.run.from : state.i;
        state.run = null;
        state.busy = false;
        restAt(target);
        return;
      }
      if (!fontsReady) await document.fonts.ready;
      if (state.run) {
        if (state.run.to === to) {
          state.run.p = clamp(p, 0, 1);
          state.run.render(state.run.p);
          return;
        }
        const origin = state.run.from;
        state.run = null;
        state.busy = false;
        restAt(origin);
      }
      if (to === state.i || to < 0 || to >= count || !GL) return;
      const dir = to > state.i ? 1 : -1;
      const numSheets = Math.abs(to - state.i);
      await Promise.all(Array.from({ length: numSheets + 1 }, (_, k) => decodeSlideImages(state.i + dir * k)));
      state.jt = jumpTimings(numSheets);
      if (beginTurn(to, dir)) {
        state.run.p = clamp(p, 0, 1);
        state.run.render(state.run.p);
      }
    }
  };

  restAt(0);
}
