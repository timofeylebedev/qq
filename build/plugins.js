// Vite plugins: SVG icon sprites, inline <head> scripts, HTML minification, CSP hashes, brotli/gzip precompression.
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, dirname, join } from "node:path";
import { createRequire } from "node:module";
import { brotliCompressSync, gzipSync, constants as zc } from "node:zlib";
import { minify as minifyJs } from "terser";
import { minify as minifyHtml } from "html-minifier-terser";

export const icons = (dir) => ({
  name: "qq-icons",
  transformIndexHtml: {
    order: "pre",
    handler(html) {
      const used = new Map();
      html = html.replace(/<svg data-icon="([\w-]+)"([^>]*)><\/svg>/g, (_, name, attrs) => {
        if (!used.has(name)) used.set(name, readFileSync(resolve(dir, name + ".svg"), "utf8").trim());
        const box = /viewBox="([^"]+)"/.exec(used.get(name))[1], [, , w, h] = box.split(" ");
        return `<svg viewBox="${box}" width="${w}" height="${h}"${attrs}${/\baria-label=|\brole=/.test(attrs) ? "" : ' aria-hidden="true"'} focusable="false"><use href="#i-${name}"/></svg>`;
      });
      if (!used.size) return html;
      const symbols = [...used].map(([name, svg]) => {
        const box = /viewBox="([^"]+)"/.exec(svg)[1];
        const paint = ["fill", "stroke", "stroke-width"].map((a) => { const m = new RegExp(`^<svg[^>]*\\s${a}="([^"]+)"`).exec(svg); return m ? ` ${a}="${m[1]}"` : ""; }).join("");
        return `<symbol id="i-${name}" viewBox="${box}"${paint}>${svg.replace(/^<svg[^>]*>|<\/svg>$/g, "")}</symbol>`;
      }).join("");
      return html.replace(/<body([^>]*)>/, `<body$1><svg class="sprite" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">${symbols}</svg>`);
    }
  }
});

export function inlineScripts(root) {
  let building = false;
  return {
    name: "qq-inline-scripts",
    configResolved(c) { building = c.command === "build"; },
    transformIndexHtml: {
      order: "pre",
      async handler(html, ctx) {
        for (const [tag, src] of [...html.matchAll(/<script data-inline src="([^"]+)"><\/script>/g)]) {
          const file = /^[./]/.test(src) ? resolve(dirname(ctx.filename), src) : createRequire(resolve(root, "package.json")).resolve(src);
          let code = readFileSync(file, "utf8");
          if (building) code = (await minifyJs(code, { ecma: 2020, compress: { passes: 2 }, mangle: true })).code;
          html = html.replace(tag, `<script>${code}</script>`);
        }
        return html;
      }
    }
  };
}

export const minifyPages = () => ({
  name: "qq-minify-html", apply: "build",
  transformIndexHtml: {
    order: "post",
    handler: (html) => minifyHtml(html, { collapseWhitespace: true, conservativeCollapse: true, removeComments: true, removeRedundantAttributes: true, removeScriptTypeAttributes: true, useShortDoctype: true, minifyJS: false, minifyCSS: true, sortAttributes: false })
  }
});

const POLICY = {
  "default-src": ["'self'"], "script-src": ["'self'"], "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:"], "media-src": ["'self'"], "font-src": ["'self'"],
  "connect-src": ["'self'"], "frame-src": ["'none'"], "object-src": ["'none'"], "base-uri": ["'self'"], "form-action": ["'self'"]
};
export const csp = () => ({
  name: "qq-csp", apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html) {
      const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`);
      const policy = Object.entries(POLICY).map(([k, v]) => `${k} ${(k === "script-src" ? v.concat(hashes) : v).join(" ")}`).join("; ");
      return html.replace(/<meta charset="utf-8">/i, (m) => `${m}<meta http-equiv="Content-Security-Policy" content="${policy}">`);
    }
  }
});

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
export const precompress = (outDir) => ({
  name: "qq-precompress", apply: "build",
  writeBundle() {
    for (const file of walk(outDir).filter((f) => /\.(html|css|js|svg|json|webmanifest|xml|txt)$/.test(f))) {
      const data = readFileSync(file);
      if (data.length < 1024) continue;
      writeFileSync(file + ".br", brotliCompressSync(data, { params: { [zc.BROTLI_PARAM_QUALITY]: 11 } }));
      writeFileSync(file + ".gz", gzipSync(data, { level: 9 }));
    }
  }
});
