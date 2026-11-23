// Copies tesseract.js's worker and its LSTM-only wasm cores (version-locked by package-lock)
// into public/ocr/, next to the committed English language file, so reading a photo never
// fetches anything from a CDN (PLAN_V2 §0.1). Runs before `dev` and `build`; the copies are
// gitignored. Usage: node scripts/copy-ocr.mjs
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const out = new URL("../public/ocr/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const tjs = dirname(require.resolve("tesseract.js/package.json"));
const core = dirname(require.resolve("tesseract.js-core/package.json"));
const files = [
  [join(tjs, "dist/worker.min.js"), "worker.min.js"],
  [join(core, "tesseract-core-lstm.wasm.js"), "tesseract-core-lstm.wasm.js"],
  [join(core, "tesseract-core-simd-lstm.wasm.js"), "tesseract-core-simd-lstm.wasm.js"],
];
for (const [from, to] of files) copyFileSync(from, join(out, to));
console.log(`copy-ocr: ${files.length} files → public/ocr/`);
