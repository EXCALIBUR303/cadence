import type { SVGProps } from "react";

/**
 * An engraved colonnade: five columns with capitals and bases under one entablature. Same rules
 * as `Arch`: hairline `currentColor` strokes, `pathLength="1"` on every path, `draw` for a
 * stroke-offset start.
 */
export function Colonnade({ draw = false, ...rest }: { draw?: boolean } & SVGProps<SVGSVGElement>) {
  const p = { pathLength: 1, ...(draw ? { strokeDasharray: 1, strokeDashoffset: 1 } : {}) };
  const xs = [28, 74, 120, 166, 212];
  return (
    <svg viewBox="0 0 240 200" fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" {...rest}>
      {/* entablature and pediment line */}
      <path data-draw d="M8 44h224M14 36h212M20 28h200M8 52h224" {...p} />
      {xs.map((x) => (
        <g key={x}>
          {/* capital */}
          <path data-draw d={`M${x - 11} 52h22M${x - 8} 60h16`} {...p} />
          {/* shaft with two flutes */}
          <path data-draw d={`M${x - 7} 60V176M${x + 7} 60V176M${x - 2} 62V174M${x + 2} 62V174`} {...p} />
          {/* base */}
          <path data-draw d={`M${x - 10} 176h20M${x - 12} 184h24`} {...p} />
        </g>
      ))}
      {/* stylobate */}
      <path data-draw d="M4 190h232M10 184h220" {...p} />
    </svg>
  );
}
