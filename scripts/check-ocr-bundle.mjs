// PLAN_V2 stage 11: the OCR bundle must not appear in the Today or Study route bundles.
// Run after `npm run build`: finds the built chunks that contain tesseract.js and checks that no
// page's client manifest loads them up front (they may only arrive through the dynamic import in
// lib/schedule/ocr.ts). Usage: node scripts/check-ocr-bundle.mjs
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../.next/", import.meta.url).pathname;
const chunksDir = join(root, "static/chunks");
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

const ocrChunks = walk(chunksDir)
  .filter((f) => f.endsWith(".js") && readFileSync(f, "utf8").includes("tesseract"))
  .map((f) => f.slice(f.indexOf("static/chunks/")));
if (ocrChunks.length === 0) {
  console.error("check-ocr-bundle: no built chunk contains tesseract.js; build first");
  process.exit(1);
}
const manifests = walk(join(root, "server/app")).filter((f) => f.endsWith("page_client-reference-manifest.js"));
const bad = [];
for (const m of manifests) {
  const text = readFileSync(m, "utf8");
  for (const c of ocrChunks) if (text.includes(c)) bad.push(`${m.slice(m.indexOf("server/app/") + 11).replace("/page_client-reference-manifest.js", "") || "/"} loads ${c}`);
}
const routes = (re) => manifests.filter((m) => re.test(m)).length;
console.log(`OCR chunks: ${ocrChunks.join(", ")}`);
console.log(`checked ${manifests.length} pages (today: ${routes(/\/today\//)}, study: ${routes(/\/study\//)})`);
if (bad.length) {
  console.error(`FAIL: pages load the OCR bundle up front:\n  ${bad.join("\n  ")}`);
  process.exit(1);
}
console.log("PASS: no page loads the OCR bundle up front; it arrives only when a photo is read");
