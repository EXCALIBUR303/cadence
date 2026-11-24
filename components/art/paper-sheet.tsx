import type { SVGProps } from "react";

/**
 * A loose sheet of ruled paper with one folded corner and a margin line. Paper fill, hairline
 * `currentColor` strokes; used under the notebook on the Desk and as the Desk's backdrop detail.
 */
export function PaperSheet({ draw = false, ...rest }: { draw?: boolean } & SVGProps<SVGSVGElement>) {
  const p = { pathLength: 1, ...(draw ? { strokeDasharray: 1, strokeDashoffset: 1 } : {}) };
  return (
    <svg viewBox="0 0 180 240" fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" {...rest}>
      <path data-draw d="M6 6h132l36 36v192H6z" fill="var(--surface-1)" {...p} />
      <path data-draw d="M138 6v36h36" {...p} />
      <path data-draw d="M32 6v228" strokeWidth={0.7} {...p} />
      <path data-draw d="M12 70h156M12 96h156M12 122h156M12 148h156M12 174h156M12 200h156" strokeWidth={0.5} {...p} />
    </svg>
  );
}
