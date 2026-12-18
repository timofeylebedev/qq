// Vite plugins: cached SVGO icon sprites, cached inline <head> scripts, HTML minification, CSP hashes, parallel precompression.
import { readFileSync, statSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, dirname } from "node:path";
import { createRequire } from "node:module";
import { promisify } from "node:util";
import { brotliCompress, gzip, constants as zc } from "node:zlib";
import { minify as minifyJs } from "terser";
import { minify as minifyHtml } from "html-minifier-terser";
import { optimize as optimizeSvg } from "svgo";
import { mapConcurrent, walk } from "./lib.mjs";

const brotliAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

const PAINT_ATTRS = ["fill", "stroke", "stroke-width"];
const SVGO_CONFIG = {
  multipass: true,
  plugins: [
    {
      name: "preset-default",
      params: {
        overrides: {
          cleanupIds: false
        }
      }
    }
  ]
};

/** Parse and SVGO-optimize an icon file once per mtime. */
function loadIcon(dir, name, cache) {
  const filePath = resolve(dir, `${name}.svg`);
  const mtime = statSync(filePath).mtimeMs;
  const cached = cache.get(name);
  if (cached && cached.mtime === mtime) return cached;

  const raw = readFileSync(filePath, "utf8").trim();
  const optimized = optimizeSvg(raw, SVGO_CONFIG).data.trim();
  const svgTag = optimized.match(/<svg\b[^>]*>/i)?.[0];
  const viewBox = svgTag?.match(/\bviewBox=["']([^"']+)["']/i)?.[1];
  if (!svgTag || !viewBox) {
    throw new Error(`qq-icons: "${name}.svg" must have a valid <svg viewBox="..."> root`);
  }

  const parts = viewBox.trim().split(/[\s,]+/);
  if (parts.length !== 4) {
    throw new Error(`qq-icons: "${name}.svg" has malformed viewBox "${viewBox}"`);
  }
  const [, , width, height] = parts;

  const paint = PAINT_ATTRS.map((attr) => {
    const m = new RegExp(`(?:^|\\s)${attr}=["']([^"']+)["']`, "i").exec(svgTag);
    return m ? ` ${attr}="${m[1]}"` : "";
  }).join("");

  const inner = optimized.replace(/^[\s\S]*?<svg\b[^>]*>|<\/svg>\s*$/gi, "");
  const entry = { mtime, viewBox, width, height, symbol: `<symbol id="i-${name}" viewBox="${viewBox}"${paint}>${inner}</symbol>` };
  cache.set(name, entry);
  return entry;
}

/** Replace <svg data-icon="name"> placeholders with <use> references and an optimized per-page sprite. */
export function icons(dir) {
  const cache = new Map();
  return {
    name: "qq-icons",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        const used = new Map();
        html = html.replace(/<svg data-icon="([\w-]+)"([^>]*)><\/svg>/g, (_, name, attrs) => {
          const icon = used.get(name) ?? loadIcon(dir, name, cache);
          used.set(name, icon);
          const a11y = /\baria-label=|\brole=/.test(attrs) ? "" : ' aria-hidden="true"';
          return `<svg viewBox="${icon.viewBox}" width="${icon.width}" height="${icon.height}"${attrs}${a11y} focusable="false"><use href="#i-${name}"/></svg>`;
        });
        if (!used.size) return html;
        const symbols = [...used.values()].map((entry) => entry.symbol).join("");
        const sprite = `<svg class="sprite" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">${symbols}</svg>`;
        return html.replace(/<body([^>]*)>/, (_, bodyAttrs) => `<body${bodyAttrs}>${sprite}`);
      }
    }
  };
}

/** Inline <script data-inline src="..."> files in <head>, caching Terser output across all pages. */
export function inlineScripts(root) {
  let building = false;
  const req = createRequire(resolve(root, "package.json"));
  const cache = new Map();

  async function readScript(file) {
    const mtime = statSync(file).mtimeMs;
    const key = `${file}:${building ? "build" : "dev"}:${mtime}`;
    if (cache.has(key)) return cache.get(key);

    let code = readFileSync(file, "utf8");
    if (building) {
      const minified = await minifyJs(code, { ecma: 2020, compress: { passes: 2 }, mangle: true });
      code = minified.code ?? code;
    }
    cache.set(key, code);
    return code;
  }

  return {
    name: "qq-inline-scripts",
    configResolved(cfg) {
      building = cfg.command === "build";
    },
    transformIndexHtml: {
      order: "pre",
      async handler(html, ctx) {
        const matches = [...html.matchAll(/<script data-inline src="([^"]+)"><\/script>/g)];
        for (const [tag, src] of matches) {
          const file = /^[./]/.test(src) ? resolve(dirname(ctx.filename), src) : req.resolve(src);
          const code = await readScript(file);
          html = html.replace(tag, () => `<script>${code}</script>`);
        }
        return html;
      }
    }
  };
}

/** Minify built HTML pages (runs before CSP hashing). */
export const minifyPages = () => ({
  name: "qq-minify-html",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler: (html) =>
      minifyHtml(html, {
        collapseWhitespace: true,
        conservativeCollapse: true,
        removeComments: true,
        removeRedundantAttributes: true,
        removeScriptTypeAttributes: true,
        useShortDoctype: true,
        minifyJS: false,
        minifyCSS: true,
        sortAttributes: false
      })
  }
});

const CSP_POLICY = {
  "default-src": ["'self'"],
  "script-src": ["'self'"],
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:"],
  "media-src": ["'self'"],
  "font-src": ["'self'"],
  "connect-src": ["'self'"],
  "frame-src": ["'none'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"]
};

/** Inject a strict Content-Security-Policy meta tag with deduplicated sha256 hashes of inline scripts. */
export const csp = () => ({
  name: "qq-csp",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html) {
      const hashes = new Set();
      for (const [, attrs, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (/\bsrc=|\btype=["']application\/json["']/i.test(attrs)) continue;
        if (!code) continue;
        hashes.add(`'sha256-${createHash("sha256").update(code).digest("base64")}'`);
      }
      const policy = Object.entries(CSP_POLICY)
        .map(([directive, values]) => `${directive} ${(directive === "script-src" ? [...values, ...hashes] : values).join(" ")}`)
        .join("; ");

      const charsetTag = /<meta\s+charset=["']?utf-8["']?\s*\/?>/i;
      if (!charsetTag.test(html)) {
        throw new Error("qq-csp: could not find <meta charset=\"utf-8\"> to attach CSP meta tag");
      }
      return html.replace(charsetTag, (match) => `${match}<meta http-equiv="Content-Security-Policy" content="${policy}">`);
    }
  }
});

const COMPRESSIBLE = /\.(html|css|js|svg|json|webmanifest|xml|txt)$/;

/** Precompress built static assets with Brotli-11 and Gzip-9 in parallel across worker threads. */
export const precompress = (outDir) => ({
  name: "qq-precompress",
  apply: "build",
  async writeBundle() {
    const files = walk(outDir).filter((file) => COMPRESSIBLE.test(file));
    await mapConcurrent(files, 8, async (file) => {
      const data = readFileSync(file);
      if (data.length < 1024) return;
      const [br, gz] = await Promise.all([
        brotliAsync(data, { params: { [zc.BROTLI_PARAM_QUALITY]: 11 } }),
        gzipAsync(data, { level: 9 })
      ]);
      await Promise.all([writeFile(file + ".br", br), writeFile(file + ".gz", gz)]);
    });
  }
});
