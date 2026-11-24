import type { SVGProps } from "react";

/**
 * An engraved arch: a round-headed doorway between two piers, with a keystone and voussoir
 * lines. Hairline strokes in `currentColor`, so it takes `--stone` (or any colour) from its
 * parent. Every path has `pathLength="1"`, so a timeline can draw it with a plain
 * `stroke-dashoffset` from 1 to 0 (the landing pages do), and `draw` shows it half-drawn at rest
 * for that: leave it off for a finished engraving.
 */
export function Arch({ draw = false, ...rest }: { draw?: boolean } & SVGProps<SVGSVGElement>) {
  const p = { pathLength: 1, ...(draw ? { strokeDasharray: 1, strokeDashoffset: 1 } : {}) };
  return (
    <svg viewBox="0 0 240 300" fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" {...rest}>
      {/* piers */}
      <path data-draw d="M24 296V120M56 296V120M184 296V120M216 296V120" {...p} />
      {/* the arch: outer and inner rings */}
      <path data-draw d="M24 120A96 96 0 0 1 216 120" {...p} />
      <path data-draw d="M56 120A64 64 0 0 1 184 120" {...p} />
      {/* voussoirs */}
      <path data-draw d="M31 94L61 108M47 68L72 90M72 44L90 74M104 28L110 62M136 28L130 62M168 44L150 74M193 68L168 90M209 94L179 108" {...p} />
      {/* keystone */}
      <path data-draw d="M110 22h20l-3 22h-14z" {...p} />
      {/* plinth, step and threshold */}
      <path data-draw d="M16 296h208M8 288h224M56 296V176M184 296V176" {...p} />
      <path data-draw d="M56 176h128M56 236h128" {...p} />
    </svg>
  );
}
