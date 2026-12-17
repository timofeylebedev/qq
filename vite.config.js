// Vite config: builds HTML from templates (build/pages.mjs), processes CSS/HTML/CSP, and attaches site-kit studio in dev.
import { defineConfig } from "vite";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { typeset } from "site-kit/typeset/vite";
import { studio } from "site-kit/studio/vite";
import { icons, inlineScripts, minifyPages, csp, precompress } from "./build/plugins.js";

const root = import.meta.dirname, src = resolve(root, "src"), dist = resolve(root, "dist");
const writePages = (dev = false) => JSON.parse(execFileSync(process.execPath, [...(dev ? ["--import", "site-kit/studio/srcmap/register.mjs"] : []), "-e",
  `import("./build/pages.mjs").then(m => process.stdout.write(JSON.stringify(m.pages())))`], { cwd: root, encoding: "utf8" }));

const pagesPlugin = () => ({
  name: "qq-pages",
  configureServer(server) {
    const watched = [resolve(src, "templates"), resolve(root, "data"), resolve(src, "data")];
    server.watcher.add(watched);
    server.watcher.on("change", (file) => {
      if (!watched.some((d) => file.startsWith(d))) return;
      if (file.startsWith(resolve(root, "data"))) { execFileSync(process.execPath, ["build/data.mjs"], { cwd: root }); execFileSync(process.execPath, ["build/taste.mjs"], { cwd: root }); }
      writePages(true);
      server.ws.send({ type: "full-reload" });
    });
  }
});

export default defineConfig(({ command, isPreview }) => {
  const list = writePages(command === "serve" && !isPreview);
  return {
    root: src, base: "./", publicDir: resolve(root, "public"),
    plugins: [pagesPlugin(), inlineScripts(root), icons(resolve(src, "assets/icons")), typeset(), minifyPages(), csp(), precompress(dist), studio()],
    css: { transformer: "lightningcss", lightningcss: { drafts: { customMedia: true }, targets: { chrome: 111 << 16, safari: (16 << 16) | (4 << 8), ios_saf: (16 << 16) | (4 << 8), firefox: 121 << 16, edge: 111 << 16 } } },
    server: { watch: { ignored: ["**/src/index.html", ...["catalog", "coffee", "business", "faq", "delivery", "contacts", "privacy", "about", "cart", "favourites", "checkout", "account"].map((d) => `**/src/${d}/**`)] } },
    build: {
      outDir: dist, emptyOutDir: true, target: ["chrome111", "safari16.4", "ios16.4", "firefox121", "edge111"],
      cssMinify: "lightningcss", assetsInlineLimit: 0, modulePreload: { polyfill: false },
      rollupOptions: { input: Object.fromEntries(list.map((p) => [p.replace(/\/?index\.html$/, "") || "index", resolve(src, p)])) }
    }
  };
});
