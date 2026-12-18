// Build AVIF and WebP responsive images from assets-src/img into src/assets/img + src/data/images.json.
import sharp from "sharp";
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { basename, extname, resolve } from "node:path";
import { fromRoot, mapConcurrent, writeJsonIfChanged } from "./lib.mjs";

const SRC_DIR = fromRoot("assets-src/img");
const OUT_DIR = fromRoot("src/assets/img");

const CUSTOM_WIDTHS = {
  "hero-roast": [640, 960, 1280],
  "approach-people": [720, 1080, 1440],
  "approach-bean": [600, 900, 1208],
  "farm-drying": [672, 1008, 1344],
  "pack-flat": [512],
  "promo-packs": [640, 960, 1280, 1600],
  "business-cafe": [640, 960, 1368]
};

const isFresh = (srcMtime, outPath) => existsSync(outPath) && statSync(outPath).mtimeMs >= srcMtime;

mkdirSync(OUT_DIR, { recursive: true });
const files = readdirSync(SRC_DIR)
  .filter((file) => /\.(png|jpe?g|webp|tiff?)$/i.test(file))
  .sort();

const expected = new Set();
const manifestEntries = await mapConcurrent(files, 4, async (file) => {
  const name = basename(file, extname(file));
  const srcPath = resolve(SRC_DIR, file);
  const srcMtime = statSync(srcPath).mtimeMs;
  const image = sharp(srcPath);
  const { width, height } = await image.metadata();
  const widths = [...new Set((CUSTOM_WIDTHS[name] || [480, 800, 1200]).map((w) => Math.min(w, width)))];

  for (const w of widths) {
    const avifPath = resolve(OUT_DIR, `${name}-${w}.avif`);
    const webpPath = resolve(OUT_DIR, `${name}-${w}.webp`);
    expected.add(`${name}-${w}.avif`);
    expected.add(`${name}-${w}.webp`);
    const jobs = [];
    if (!isFresh(srcMtime, avifPath)) {
      jobs.push(image.clone().resize(w).avif({ quality: 52, effort: 6 }).toFile(avifPath));
    }
    if (!isFresh(srcMtime, webpPath)) {
      jobs.push(image.clone().resize(w).webp({ quality: 78, effort: 6 }).toFile(webpPath));
    }
    if (jobs.length) await Promise.all(jobs);
  }

  return [name, { widths, ratio: Math.round((width / height) * 1e4) / 1e4 }];
});

for (const file of readdirSync(OUT_DIR)) {
  if (/\.(avif|webp)$/i.test(file) && !expected.has(file)) {
    unlinkSync(resolve(OUT_DIR, file));
  }
}

const manifest = Object.fromEntries(manifestEntries);
writeJsonIfChanged("src/data/images.json", manifest);
console.log(`src/data/images.json: ${manifestEntries.length} images`);
