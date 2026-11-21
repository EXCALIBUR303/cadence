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
  for (const s of ["bg", "surface-1", "surface-2", "surface-3"]) {
    pairs.push(["text", s, AA], ["text-muted", s, AA], ["text-faint", s, AA, "small captions and labels are set in faint: AA, not just large-text AA"]);
  }
  const accents = ["accent-iris", "accent-terracotta", "accent-rose", "accent-teal"];
  for (const s of ["bg", "surface-1"]) {
    for (const a of accents) pairs.push([a, s, UI, "accent as UI/focus/large text"]);
    pairs.push(["urgency-near", s, AA], ["urgency-now", s, AA], ["danger", s, AA]);
    for (let i = 1; i <= 10; i++) pairs.push([`subject-${i}`, s, UI, "identity color (UI)"]);
  }
  for (const a of accents) pairs.push(["accent-fg", a, AA, "primary button label"]);
  pairs.push(["paper-ink", "paper", AA, "PDF paper"]);
  // text that happens to sit on a dot of the background lattice, or on a ring behind the dial
  for (const s of ["dot-on-bg", "ring-on-bg"]) {
    for (const fg of ["text", "text-muted", "text-faint", "urgency-near", "urgency-now"]) pairs.push([fg, s, AA, "on the background layer"]);
  }
  return pairs;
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
  return { ...t, "dot-on-bg": compositeOver(t.text, pct("dot"), t.bg), "ring-on-bg": compositeOver(t.text, pct("ring"), t.bg) };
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
