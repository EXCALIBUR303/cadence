// WCAG contrast check for the Cadence tokens in app/globals.css.
// Usage: node scripts/check-contrast.mjs   (exit code 1 on any failure)
import { readFileSync } from "node:fs";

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

// oklch(L C H [/ a]) -> linear sRGB (clamped), returns [r,g,b, inGamut]
function oklchToLinear(str) {
  const m = str.match(/oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (!m) return null;
  const [L, C, h] = [+m[1], +m[2], (+m[3] * Math.PI) / 180];
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const [l, mm, s] = [l_ ** 3, m_ ** 3, s_ ** 3];
  const rgb = [
    4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s,
  ];
  const inGamut = rgb.every((c) => c >= -0.001 && c <= 1.001);
  return [...rgb.map((c) => Math.min(1, Math.max(0, c))), inGamut];
}

function lum(str) {
  const hex = str.match(/^#([0-9a-f]{6})$/i);
  let rgb;
  if (hex) {
    const n = parseInt(hex[1], 16);
    rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
  } else {
    const r = oklchToLinear(str);
    if (!r) throw new Error("cannot parse " + str);
    rgb = r.slice(0, 3);
  }
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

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
