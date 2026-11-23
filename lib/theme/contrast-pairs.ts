/**
 * Every colour pair Cadence promises a contrast ratio for: [foreground, background, minimum, note].
 * Shared by `scripts/check-contrast.mjs` (static tokens) and `tests/sky.test.ts` (the Auto
 * palette sampled across a year). Erasable TypeScript only, so Node can import it directly.
 */
import { compositeOver } from "./oklch.ts";
export type Pair = [fg: string, bg: string, min: number, note?: string];

export function contrastPairs(): Pair[] {
  const AA = 4.5;
  const UI = 3;
  const pairs: Pair[] = [];
  for (const s of ["bg", "surface-0", "surface-1", "surface-2", "surface-3", "surface-4"]) {
    pairs.push(["text", s, AA], ["text-muted", s, AA], ["text-faint", s, AA, "small captions and labels are set in faint: AA, not just large-text AA"]);
  }
  const accents = ["accent-iris", "accent-terracotta", "accent-rose", "accent-teal"];
  for (const s of ["bg", "surface-1"]) {
    pairs.push(["stone", s, UI, "engraving strokes and chart axes (V3)"]);
    for (const a of accents) pairs.push([a, s, UI, "accent as UI/focus/large text"]);
    pairs.push(["urgency-near", s, AA], ["urgency-now", s, AA], ["danger", s, AA]);
    for (let i = 1; i <= 10; i++) pairs.push([`subject-${i}`, s, UI, "identity color (UI)"]);
  }
  // charts sit on the sunken well: the accents and pigments must read there too
  for (const a of accents) pairs.push([a, "surface-0", UI, "accent on a chart plot"]);
  for (let i = 1; i <= 10; i++) pairs.push([`subject-${i}`, "surface-0", UI, "identity color on a chart plot"]);
  for (const a of accents) pairs.push(["accent-fg", a, AA, "primary button label"]);
  pairs.push(["paper-ink", "paper", AA, "PDF paper"]);
  // text that happens to sit on a dot of the background lattice, or on a ring behind the dial
  for (const s of ["dot-on-bg", "ring-on-bg"]) {
    for (const fg of ["text", "text-muted", "text-faint", "urgency-near", "urgency-now"]) pairs.push([fg, s, AA, "on the background layer"]);
  }
  return pairs;
}

const OKLCH = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/;
/** The same colour with its lightness moved by `dL` (what CSS does with `oklch(from … calc(l + dL) c h)`). */
function shiftL(color: string, dL: number): string {
  const m = color.match(OKLCH);
  if (!m) throw new Error("not an oklch colour: " + color);
  const L = Math.min(1, Math.max(0, +m[1] + dL));
  return `oklch(${L.toFixed(4)} ${m[2]} ${m[3]})`;
}

/**
 * The V3 tokens that globals.css derives from the sun-driven ones with relative colour syntax
 * (so they follow the Auto palette): the sunken well, the top sheet and the engraving stone.
 * The offsets here must match the CSS (docs/v3/ARCHITECTURE.md §1.1).
 */
export function withDerived(t: Record<string, string>): Record<string, string> {
  const dark = +t.bg.match(OKLCH)![1] < 0.5;
  return {
    ...t,
    "surface-0": shiftL(t.bg, -0.025),
    "surface-4": dark ? t["surface-3"] : shiftL(t["surface-1"], 0.005),
    stone: shiftL(t.text, dark ? -0.24 : 0.28),
  };
}

/**
 * Adds the colours of the background layer (globals.css `--dot`, `--ring`: the text colour at a
 * few percent) as they land on `--bg`, so the pairs above can test text on top of them. Call it
 * after any sun-driven variables are applied, since it follows `--bg` and `--text`.
 */
export function withBackdrop(t: Record<string, string>): Record<string, string> {
  const pct = (name: string) => {
    const m = t[name]?.match(/var\(--text\)\s+([\d.]+)%/);
    if (!m) throw new Error(`--${name} must be color-mix(in oklab, var(--text) N%, transparent)`);
    return +m[1] / 100;
  };
  return withDerived({ ...t, "dot-on-bg": compositeOver(t.text, pct("dot"), t.bg), "ring-on-bg": compositeOver(t.text, pct("ring"), t.bg) });
}

/** Token values for both families, read from the text of `app/globals.css`. */
export function themeTokens(css: string): { dark: Record<string, string>; light: Record<string, string> } {
  const block = (selectorRe: string) => {
    const m = css.match(new RegExp(selectorRe + "\\s*\\{([\\s\\S]*?)\\n\\}", "m"));
    if (!m) throw new Error("block not found: " + selectorRe);
    const out: Record<string, string> = {};
    for (const [, k, v] of m[1].matchAll(/--([\w-]+):\s*([^;]+);/g)) out[k] = v.trim();
    return out;
  };
  const dark = block("^:root,\\s*\\[data-theme=\"dark\"\\]");
  return { dark, light: { ...dark, ...block('\\[data-theme="light"\\]') } };
}
