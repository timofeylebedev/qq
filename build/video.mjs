// Encode hero video (1280px, 1920px H.264) and poster WebP from source/hero.mp4 via ffmpeg.
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { fromRoot } from "./lib.mjs";

const srcPath = fromRoot(process.argv[2] || "source/hero.mp4");
const outDir = fromRoot("src/assets/video");

if (!existsSync(srcPath)) throw new Error(`build/video.mjs: no video original at ${srcPath}`);
mkdirSync(outDir, { recursive: true });

const runFfmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });

for (const width of [1280, 1920]) {
  runFfmpeg(
    "-i", srcPath,
    "-an",
    "-vf", `scale=${width}:-2,format=yuv420p`,
    "-c:v", "libx264",
    "-preset", "slow",
    "-crf", "32",
    "-profile:v", "high",
    "-movflags", "+faststart",
    resolve(outDir, `hero-${width}.mp4`)
  );
}

const posterPng = resolve(outDir, "poster.tmp.png");
try {
  runFfmpeg("-i", srcPath, "-frames:v", "1", "-vf", "scale=1920:-2", posterPng);
  await sharp(posterPng).webp({ quality: 72, effort: 6 }).toFile(resolve(outDir, "hero-poster.webp"));
} finally {
  if (existsSync(posterPng)) unlinkSync(posterPng);
}
