// Encode hero video (1280px, 1920px H.264) and poster WebP from source/hero.mp4 via ffmpeg.
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { mkdirSync, existsSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const SRC = resolve(root, process.argv[2] || "source/hero.mp4"), OUT = resolve(root, "src/assets/video");
if (!existsSync(SRC)) throw new Error("no video original at " + SRC);
mkdirSync(OUT, { recursive: true });

const ff = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
for (const w of [1280, 1920]) ff("-i", SRC, "-an", "-vf", `scale=${w}:-2,format=yuv420p`, "-c:v", "libx264", "-preset", "slow", "-crf", "32", "-profile:v", "high", "-movflags", "+faststart", resolve(OUT, `hero-${w}.mp4`));
const png = resolve(OUT, "poster.tmp.png");
ff("-i", SRC, "-frames:v", "1", "-vf", "scale=1920:-2", png);
await sharp(png).webp({ quality: 72, effort: 6 }).toFile(resolve(OUT, "hero-poster.webp"));
unlinkSync(png);
