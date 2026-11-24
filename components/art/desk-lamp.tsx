import type { SVGProps } from "react";

/**
 * An engraved desk lamp seen from above and to the side: a weighted base, two jointed arms and a
 * conical shade, with a few hatch strokes on the shade. Hairline `currentColor` strokes; the
 * shade's fill is the paper colour so it sits on the desk, not through it. Every path carries
 * `pathLength="1"` and `draw` starts them undrawn, as in the other engravings.
 */
export function DeskLamp({ draw = false, ...rest }: { draw?: boolean } & SVGProps<SVGSVGElement>) {
  const p = { pathLength: 1, ...(draw ? { strokeDasharray: 1, strokeDashoffset: 1 } : {}) };
  return (
    <svg viewBox="0 0 220 260" fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" {...rest}>
      {/* base */}
      <ellipse data-draw cx={150} cy={236} rx={44} ry={12} {...p} />
      <path data-draw d="M106 236v-8c0-6 20-10 44-10s44 4 44 10v8" {...p} />
      {/* lower arm and joint */}
      <path data-draw d="M150 218L96 130" {...p} />
      <path data-draw d="M154 216L100 128" {...p} />
      <circle data-draw cx={98} cy={129} r={6} {...p} />
      <circle data-draw cx={150} cy={218} r={5} {...p} />
      {/* upper arm */}
      <path data-draw d="M95 124L52 58" {...p} />
      <path data-draw d="M101 121L58 55" {...p} />
      <circle data-draw cx={55} cy={57} r={6} {...p} />
      {/* shade */}
      <path data-draw d="M18 52L46 10C54 2 78 2 86 10L108 56C100 66 30 66 18 52Z" fill="var(--surface-1)" {...p} />
      <path data-draw d="M24 46C40 58 88 58 102 50" {...p} />
      <path data-draw d="M36 36l-6 12M48 28l-6 20M62 26l-4 24M76 28l-1 22M88 32l3 20" strokeWidth={0.7} {...p} />
    </svg>
  );
}
