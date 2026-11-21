/**
 * The landing page's pointer glow (components/welcome/dot-field.tsx), over the app's own dot
 * lattice (globals.css `--dot`, `--dot-gap` on <body>): dots 24 px apart, the text colour at 7%.
 */
export const DOT = {
  gap: 24,
  /** radius of a resting dot, px (a 1.6 px-wide dot) */
  r: 0.8,
  alpha: 0.07,
  /** how far the glow reaches from the pointer, px */
  reach: 120,
  /** the brightest a dot gets, and its largest radius (a 3.2 px-wide dot at the pointer) */
  maxAlpha: 0.32,
  maxR: 1.6,
  /** ms the glow lingers after the pointer stops; then frames stop */
  linger: 300,
} as const;

/** A dot `d` px from the pointer, at glow `intensity` (0–1): its alpha and radius, or null if untouched. */
export function dotGlow(d: number, intensity: number): { alpha: number; r: number } | null {
  if (d >= DOT.reach || intensity <= 0) return null;
  const f = (1 - d / DOT.reach) ** 2 * Math.min(1, intensity);
  return { alpha: DOT.alpha + f * (DOT.maxAlpha - DOT.alpha), r: DOT.r + f * (DOT.maxR - DOT.r) };
}
