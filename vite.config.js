// Vite config: builds HTML from templates (build/pages.mjs), processes CSS/HTML/CSP, and attaches site-kit studio in dev.
import { defineConfig } from "vite";
import { existsSync } from "node:fs";
import { resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";
import { typeset } from "site-kit/typeset/vite";
import { studio } from "site-kit/studio/vite";
import { PAGE_DIRS } from "./build/lib.mjs";
import { icons, inlineScripts, minifyPages, csp, precompress } from "./build/plugins.js";

const ROOT = import.meta.dirname;
const SRC = resolve(ROOT, "src");
const DIST = resolve(ROOT, "dist");
const PAGES_MARKER = "__QQ_PAGES__:";

const isInside = (file, dir) => file === dir || file.startsWith(dir + sep);

/**
 * Generate HTML pages in a fresh Node process.
 * In dev, loads site-kit's studio srcmap register hook strictly in the child process so dist/ stays clean.
 */
function writePages(dev = false) {
  const args = [
    ...(dev ? ["--import", "site-kit/studio/srcmap/register.mjs"] : []),
    "-e",
    `import("./build/pages.mjs").then((m) => process.stdout.write(${JSON.stringify(PAGES_MARKER)} + JSON.stringify(m.pages())))`
  ];
  const stdout = execFileSync(process.execPath, args, { cwd: ROOT, encoding: "utf8" });
  const markerIdx = stdout.lastIndexOf(PAGES_MARKER);
  if (markerIdx < 0) throw new Error("vite.config.js: build/pages.mjs produced no page list");
  return JSON.parse(stdout.slice(markerIdx + PAGES_MARKER.length));
}

function pagesPlugin() {
  const templatesDir = resolve(SRC, "templates");
  const dataDir = resolve(ROOT, "data");
  const srcDataDir = resolve(SRC, "data");
  const designDir = resolve(ROOT, "design");
  const iconsDir = resolve(SRC, "assets/icons");
  const buildPagesFile = resolve(ROOT, "build/pages.mjs");
  const buildDigitsFile = resolve(ROOT, "build/digits.mjs");
  const scaleFile = resolve(designDir, "scale.json");
  const colorsFile = resolve(designDir, "colors.json");
  const digitsFile = resolve(designDir, "digits.json");
  const countriesFile = resolve(designDir, "countries.json");

  return {
    name: "qq-pages",
    configureServer(server) {
      server.watcher.add([
        templatesDir,
        dataDir,
        srcDataDir,
        iconsDir,
        buildPagesFile,
        buildDigitsFile,
        scaleFile,
        colorsFile,
        digitsFile,
        countriesFile
      ]);

      const pending = new Set();
      let timer = null;
      let rebuilding = false;

      const flush = () => {
        timer = null;
        if (rebuilding || !pending.size) return;
        const files = [...pending];
        pending.clear();

        const needsData = files.some((f) => isInside(f, dataDir) && existsSync(f));
        const needsDigits = files.includes(digitsFile) && existsSync(digitsFile);
        const needsTokens =
          (files.includes(scaleFile) && existsSync(scaleFile)) ||
          (files.includes(colorsFile) && existsSync(colorsFile));
        const needsPages =
          needsData ||
          needsDigits ||
          (files.includes(countriesFile) && existsSync(countriesFile)) ||
          files.some((f) => isInside(f, srcDataDir) && f.endsWith(".json") && existsSync(f)) ||
          files.some((f) => isInside(f, templatesDir) || f === buildPagesFile || f === buildDigitsFile);
        const needsIconReload = files.some((f) => isInside(f, iconsDir) && f.endsWith(".svg"));

        if (!needsData && !needsDigits && !needsTokens && !needsPages && !needsIconReload) return;

        rebuilding = true;
        try {
          if (needsData) {
            execFileSync(process.execPath, ["build/prepare.mjs", "--data", "--quiet"], { cwd: ROOT, stdio: "inherit" });
          }
          if (needsTokens || needsDigits) {
            execFileSync(process.execPath, ["build/prepare.mjs", "--tokens", "--quiet"], { cwd: ROOT, stdio: "inherit" });
          }
          if (needsPages) {
            writePages(true);
            server.ws.send({ type: "full-reload" });
          } else if (needsIconReload) {
            server.ws.send({ type: "full-reload" });
          }
        } catch (err) {
          server.config.logger.error(`[qq-pages] rebuild failed:\n${err.message || err}`);
        } finally {
          setTimeout(() => {
            rebuilding = false;
          }, 150);
        }
      };

      const onFsChange = (file) => {
        if (rebuilding) return;
        const watched =
          isInside(file, dataDir) ||
          (isInside(file, srcDataDir) && file.endsWith(".json")) ||
          isInside(file, templatesDir) ||
          (isInside(file, iconsDir) && file.endsWith(".svg")) ||
          file === buildPagesFile ||
          file === buildDigitsFile ||
          file === scaleFile ||
          file === colorsFile ||
          file === digitsFile ||
          file === countriesFile;
        if (!watched) return;
        pending.add(file);
        clearTimeout(timer);
        timer = setTimeout(flush, 80);
      };

      server.watcher.on("change", onFsChange);
      server.watcher.on("add", onFsChange);
      server.watcher.on("unlink", onFsChange);
    }
  };
}

export default defineConfig(({ command, isPreview }) => {
  const pageList = isPreview ? [] : writePages(command === "serve");
  return {
    root: SRC,
    base: "./",
    publicDir: resolve(ROOT, "public"),
    plugins: [
      pagesPlugin(),
      inlineScripts(ROOT),
      icons(resolve(SRC, "assets/icons")),
      typeset(),
      minifyPages(),
      csp(),
      precompress(DIST),
      studio()
    ],
    css: {
      transformer: "lightningcss",
      lightningcss: {
        drafts: { customMedia: true },
        targets: {
          chrome: 111 << 16,
          safari: (16 << 16) | (4 << 8),
          ios_saf: (16 << 16) | (4 << 8),
          firefox: 121 << 16,
          edge: 111 << 16
        }
      }
    },
    server: {
      watch: {
        ignored: ["**/src/index.html", ...PAGE_DIRS.map((dir) => `**/src/${dir}/**`)]
      }
    },
    build: {
      outDir: DIST,
      emptyOutDir: true,
      target: ["chrome111", "safari16.4", "ios16.4", "firefox121", "edge111"],
      cssMinify: "lightningcss",
      assetsInlineLimit: 0,
      modulePreload: { polyfill: false },
      rollupOptions: {
        input: Object.fromEntries(
          pageList.map((page) => [page.replace(/\/?index\.html$/, "") || "index", resolve(SRC, page)])
        )
      }
    }
  };
});
