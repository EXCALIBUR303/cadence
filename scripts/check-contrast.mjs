// WCAG contrast check for the Cadence tokens in app/globals.css.
// Usage: node scripts/check-contrast.mjs   (exit code 1 on any failure)
import { readFileSync } from "node:fs";
import { contrastRatio as ratio, oklchToLinear } from "../lib/theme/oklch.ts";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

function block(selectorRe) {
  const m = css.match(new RegExp(selectorRe + "\\s*\\{([\\s\\S]*?)\\n\\}", "m"));
  if (!m) throw new Error("block not found: " + selectorRe);
  const out = {};
  for (const [, k, v] of m[1].matchAll(/--([\w-]+):\s*([^;]+);/g)) out[k] = v.trim();
  return out;
}

const dark = block("^:root");
const light = { ...dark, ...block('\\[data-theme="light"\\]') };

// [fg, bg, min ratio, note]
const AA = 4.5, UI = 3;
const surfaces = ["bg", "surface-1", "surface-2", "surface-3"];
const pairs = [];
for (const s of surfaces) {
  pairs.push(["text", s, AA], ["text-muted", s, AA], ["text-faint", s, AA, "small captions and labels are set in faint: AA, not just large-text AA"]);
}
const ACCENTS = ["accent-iris", "accent-terracotta", "accent-rose", "accent-teal"];
for (const s of ["bg", "surface-1"]) {
  for (const a of ACCENTS) pairs.push([a, s, UI, "accent as UI/focus/large text"]);
  pairs.push(["urgency-near", s, AA], ["urgency-now", s, AA], ["danger", s, AA]);
  for (let i = 1; i <= 10; i++) pairs.push([`subject-${i}`, s, UI, "identity color (UI)"]);
}
for (const a of ACCENTS) pairs.push(["accent-fg", a, AA, "primary button label"]);
pairs.push(["paper-ink", "paper", AA, "PDF paper"]);

let fails = 0;
for (const [name, theme] of [["dark", dark], ["light", light]]) {
  console.log(`\n== ${name} ==`);
  for (const [fg, bg, min, note] of pairs) {
    const r = ratio(theme[fg], theme[bg]);
    const ok = r >= min;
    if (!ok) fails++;
    console.log(
      `${ok ? "PASS" : "FAIL"}  ${fg.padEnd(14)} on ${bg.padEnd(10)} ${r.toFixed(2).padStart(5)}  (need ${min})${note ? "  " + note : ""}`,
    );
  }
  // gamut report for the identity palette + accents
  const clipped = Object.entries(theme)
    .filter(([k, v]) => /^(subject-|accent-(iris|terracotta|rose|teal)$|urgency|danger)/.test(k) && oklchToLinear(v) && !oklchToLinear(v)[3])
    .map(([k]) => k);
  if (clipped.length) console.log("note: outside sRGB gamut (will clip):", clipped.join(", "));
}

console.log(fails ? `\n${fails} failing pair(s)` : "\nAll pairs pass");
process.exit(fails ? 1 : 0);
