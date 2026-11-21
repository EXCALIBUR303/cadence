/**
 * Every colour pair Cadence promises a contrast ratio for: [foreground, background, minimum, note].
 * Shared by `scripts/check-contrast.mjs` (static tokens) and `tests/sky.test.ts` (the Auto
 * palette sampled across a year). Erasable TypeScript only, so Node can import it directly.
 */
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
  return pairs;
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
  const dark = block("^:root");
  return { dark, light: { ...dark, ...block('\\[data-theme="light"\\]') } };
}
