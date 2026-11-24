import type { SVGProps } from "react";

/**
 * An engraved stack of three books, each a slightly different width and turned a little, with
 * page edges drawn as fine lines and a title band on the spine. Paper fills (`--surface-1` and
 * `--surface-2`) so the stack has body on the desk. Hairline `currentColor` strokes; `draw` as in
 * the other engravings.
 */
export function BookStack({ draw = false, ...rest }: { draw?: boolean } & SVGProps<SVGSVGElement>) {
  const p = { pathLength: 1, ...(draw ? { strokeDasharray: 1, strokeDashoffset: 1 } : {}) };
  return (
    <svg viewBox="0 0 260 200" fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" {...rest}>
      {/* bottom book */}
      <path data-draw d="M10 172h236v22H10z" fill="var(--surface-2)" {...p} />
      <path data-draw d="M14 178h224M14 184h224M14 189h224" strokeWidth={0.6} {...p} />
      <path data-draw d="M10 172v22M22 172v22" {...p} />
      {/* middle book, turned */}
      <g transform="rotate(-2 130 150)">
        <path data-draw d="M26 142h200v26H26z" fill="var(--surface-1)" {...p} />
        <path data-draw d="M32 149h188M32 156h188M32 162h188" strokeWidth={0.6} {...p} />
        <path data-draw d="M26 142v26M38 142v26M210 148h8v14h-8z" {...p} />
      </g>
      {/* top book */}
      <g transform="rotate(3 140 118)">
        <path data-draw d="M44 96h176v24H44z" fill="var(--surface-2)" {...p} />
        <path data-draw d="M50 103h164M50 109h164M50 114h164" strokeWidth={0.6} {...p} />
        <path data-draw d="M44 96v24M56 96v24M196 100h12v16h-12z" {...p} />
      </g>
    </svg>
  );
}
