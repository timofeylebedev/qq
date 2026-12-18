// Shared filesystem, CLI, and text-cleaning utilities for build scripts.
// Note: build/tokens.mjs stays self-contained because site-kit studio copies it in isolation.
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const ROOT = resolve(import.meta.dirname, "..");

/** Resolve a path relative to the repository root. */
export const fromRoot = (...segments) => resolve(ROOT, ...segments);

/** Read a UTF-8 file relative to the repository root (or an absolute path). */
export const readText = (path) => readFileSync(fromRoot(path), "utf8");

/** Read and parse a JSON file relative to the repository root. */
export const readJson = (path) => JSON.parse(readText(path));

/** Write text to disk only when content differs, creating parent directories. */
export function writeTextIfChanged(path, content) {
  const fullPath = fromRoot(path);
  if (existsSync(fullPath) && readFileSync(fullPath, "utf8") === content) return false;
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content);
  return true;
}

/** Serialize JSON (with trailing newline) and write only if changed. */
export function writeJsonIfChanged(path, data, indent = 1) {
  const text = (indent ? JSON.stringify(data, null, indent) : JSON.stringify(data)) + "\n";
  return writeTextIfChanged(path, text);
}

/** Recursively walk a directory and return sorted absolute file paths. */
export function walk(dir) {
  const fullDir = fromRoot(dir);
  const out = [];
  for (const name of readdirSync(fullDir).sort()) {
    const full = join(fullDir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

/** Check whether the current ESM module was executed directly as a CLI script. */
export function isMain(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return metaUrl === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return metaUrl === pathToFileURL(resolve(process.argv[1])).href;
  }
}

/** Strip editorial [bracketed notes] and normalize internal whitespace. */
export const stripNotes = (value) =>
  String(value || "")
    .replace(/\s*\[[^\]]*\]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Normalize Russian typography glitches from raw CSV cells in the build. */
export const cleanCopy = (value) => stripNotes(value).replace(/№(?=\d)/g, "№ ");

/** Shared processing classification patterns used by data.mjs and taste.mjs. */
export const PROCESS_PATTERNS = [
  { code: "semi-anaerobic", label: "Полуанаэробная", ru: "полуанаэробная", re: /полуанаэроб/i },
  { code: "anaerobic", label: "Анаэробная", ru: "анаэробная", re: /(^|[^у])анаэроб/i },
  { code: "culturing", label: "Культуринг", ru: "культуринг", re: /культуринг|ко-?фермент|culturing/i },
  { code: "natural", label: "Натуральная", ru: "натуральная", re: /натурал/i },
  { code: "washed", label: "Мытая", ru: "мытая", re: /мыт/i },
  { code: "honey", label: "Хани", ru: "хани", re: /хани|honey|pulped/i },
  { code: "wet-hull", label: "Вэт-халл", ru: "вэт-халл", re: /вэт-халл|wet-?hull|гилинг/i },
  { code: "decaf", label: "Декаф", ru: "декаф", re: /декаф/i },
  { code: "ice", label: null, ru: "ice", re: /\bice\b/i }
];

/** Extract canonical process codes from a processing description string. */
export const processCodes = (text) => {
  const clean = stripNotes(text);
  return PROCESS_PATTERNS.filter((entry) => entry.re.test(clean)).map((entry) => entry.code);
};

/** Top-level generated HTML page directories under src/ (kept separate from templates so vite preview can import it). */
export const PAGE_DIRS = [
  "catalog",
  "coffee",
  "business",
  "faq",
  "delivery",
  "contacts",
  "privacy",
  "about",
  "cart",
  "favourites",
  "checkout",
  "account"
];

/** Run async work over items with bounded concurrency. */
export async function mapConcurrent(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await worker(items[idx], idx);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}
