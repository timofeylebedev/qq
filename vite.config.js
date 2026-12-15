// The build of the site: `npm run dev` to work on it, `npm run build` for the finished site in dist/.
// The pages are written from templates and data first (build/pages.mjs); in dev they are written again when a
// template or the data changes, and the browser reloads.
import { defineConfig } from "vite";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { typeset } from "site-kit/typeset/vite";
import { studio } from "site-kit/studio/vite";
import { icons, inlineScripts, minifyPages, csp, precompress, containerSteps } from "./build/plugins.js";

const root = import.meta.dirname;
const src = resolve(root, "src");
const dist = resolve(root, "dist");

// run in a fresh node, so a changed template is read again. When Vite serves (never for a build), the pages are written
// with the studio's source map: every element says where in the templates it is written (site-kit studio/srcmap)
const SOURCE_MAP = ["--import", "site-kit/studio/srcmap/register.mjs"];
const writePages = (dev = false) => JSON.parse(execFileSync(process.execPath, [...(dev ? SOURCE_MAP : []), "-e",
  `import("./build/pages.mjs").then(m => process.stdout.write(JSON.stringify(m.pages())))`], { cwd: root, encoding: "utf8" }));

function pages() {
  return {
    name: "qq-pages",
    configureServer(server) {
      const watched = [resolve(src, "templates"), resolve(root, "data"), resolve(src, "data")];
      server.watcher.add(watched);
      server.watcher.on("change", (file) => {
        if (watched.some((d) => file.startsWith(d))) {
          if (file.startsWith(resolve(root, "data"))) { execFileSync(process.execPath, ["build/data.mjs"], { cwd: root }); execFileSync(process.execPath, ["build/taste.mjs"], { cwd: root }); }
          writePages(true);
          server.ws.send({ type: "full-reload" });
        }
      });
    }
  };
}

export default defineConfig(({ command, isPreview }) => {
const list = writePages(command === "serve" && !isPreview);
return {
  root: src,
  base: "./",                                   // relative addresses: the site works at a domain's root or in a folder (GitHub Pages)
  publicDir: resolve(root, "public"),
  plugins: [pages(), containerSteps(root), inlineScripts(root), icons(resolve(src, "assets/icons")), typeset(), minifyPages(), csp(), precompress(dist), studio()],   // studio: development only (apply: "serve"), at /__studio/
  css: {
    transformer: "lightningcss",
    lightningcss: { drafts: { customMedia: true }, targets: { chrome: 111 << 16, safari: (16 << 16) | (4 << 8), ios_saf: (16 << 16) | (4 << 8), firefox: 121 << 16, edge: 111 << 16 } }
  },
  server: { watch: { ignored: ["**/src/index.html", "**/src/catalog/**", "**/src/coffee/**", ...["business", "faq", "delivery", "contacts", "privacy", "about", "cart", "favourites", "checkout", "account"].map((d) => `**/src/${d}/**`)] } },
  build: {
    outDir: dist,
    emptyOutDir: true,
    target: ["chrome111", "safari16.4", "ios16.4", "firefox121", "edge111"],   // container queries and :has() (README: Browsers)
    cssMinify: "lightningcss",
    assetsInlineLimit: 0,                       // every font and picture stays a file: the CSP allows fonts only from the site itself
    modulePreload: { polyfill: false },
    rollupOptions: { input: Object.fromEntries(list.map((p) => [p.replace(/\/?index\.html$/, "") || "index", resolve(src, p)])) }
  }
};
});
