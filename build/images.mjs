// Build AVIF and WebP responsive images from assets-src/img into src/assets/img + src/data/images.json.
import sharp from "sharp";
import { readdirSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { resolve, basename, extname } from "node:path";

const root = resolve(import.meta.dirname, "..");
const SRC = resolve(root, "assets-src/img"), OUT = resolve(root, "src/assets/img");
const WIDTHS = {
  "hero-roast": [640, 960, 1280], "approach-people": [720, 1080, 1440], "approach-bean": [600, 900, 1208],
  "farm-drying": [672, 1008, 1344], "pack-flat": [512], "promo-packs": [640, 960, 1280, 1600], "business-cafe": [640, 960, 1368]
};

mkdirSync(OUT, { recursive: true });
const manifest = {};
for (const file of readdirSync(SRC).filter((f) => /\.(png|jpe?g|webp|tiff?)$/i.test(f)).sort()) {
  const name = basename(file, extname(file)), src = resolve(SRC, file);
  const { width, height } = await sharp(src).metadata();
  const widths = [...new Set((WIDTHS[name] || [480, 800, 1200]).map((w) => Math.min(w, width)))];
  for (const w of widths) {
    const base = resolve(OUT, `${name}-${w}`);
    if (!existsSync(base + ".avif")) await sharp(src).resize(w).avif({ quality: 52, effort: 6 }).toFile(base + ".avif");
    if (!existsSync(base + ".webp")) await sharp(src).resize(w).webp({ quality: 78, effort: 6 }).toFile(base + ".webp");
  }
  manifest[name] = { widths, ratio: Math.round((width / height) * 1e4) / 1e4 };
}
writeFileSync(resolve(root, "src/data/images.json"), JSON.stringify(manifest, null, 1) + "\n");
