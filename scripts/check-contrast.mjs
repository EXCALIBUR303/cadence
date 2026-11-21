// WCAG contrast check for the Cadence tokens in app/globals.css.
// Usage: node scripts/check-contrast.mjs   (exit code 1 on any failure)
import { readFileSync } from "node:fs";
import { contrastRatio as ratio, oklchToLinear } from "../lib/theme/oklch.ts";
import { contrastPairs, themeTokens, withBackdrop } from "../lib/theme/contrast-pairs.ts";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

const { dark, light } = themeTokens(css);

const pairs = contrastPairs();

let fails = 0;
for (const [name, theme] of [["dark", withBackdrop(dark)], ["light", withBackdrop(light)]]) {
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
