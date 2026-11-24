import type { SVGProps } from "react";

/**
 * A draughtsman's compass rose: two rings, four long points (N, E, S, W), four short diagonals
 * and an "N". Hairline `currentColor` strokes; `draw` starts every path at `stroke-dashoffset: 1`
 * (they carry `pathLength="1"`) for a timeline to draw.
 */
export function CompassRose({ draw = false, ...rest }: { draw?: boolean } & SVGProps<SVGSVGElement>) {
  const p = { pathLength: 1, ...(draw ? { strokeDasharray: 1, strokeDashoffset: 1 } : {}) };
  return (
    <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth={0.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" {...rest}>
      <circle data-draw cx={60} cy={60} r={50} {...p} />
      <circle data-draw cx={60} cy={60} r={42} {...p} />
      {/* the four long points */}
      <path data-draw d="M60 6L67 60L60 114L53 60Z" {...p} />
      <path data-draw d="M6 60L60 53L114 60L60 67Z" {...p} />
      {/* the short diagonals */}
      <path data-draw d="M27 27L60 56L93 27L64 60L93 93L60 64L27 93L56 60Z" {...p} />
      <path data-draw d="M60 6V1M60 119v-5M6 60H1M119 60h-5" {...p} />
    </svg>
  );
}
