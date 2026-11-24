import { useId, type SVGProps } from "react";

/**
 * Drafting-paper grid: a fine minor grid (a pattern, so it costs one element) and major lines
 * (real lines, so a timeline can draw them: each carries `data-major="x"` or `"y"`). Hairline
 * strokes in `--stone-faint`; the minor grid is the thing a timeline fades in to 0.6.
 */
export function DraftingGrid({
  width,
  height,
  minor = 8,
  major = 40,
  ...rest
}: { width: number; height: number; minor?: number; major?: number } & Omit<SVGProps<SVGSVGElement>, "width" | "height">) {
  const id = useId();
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = 0; x <= width; x += major) xs.push(x);
  for (let y = 0; y <= height; y += major) ys.push(y);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" fill="none" aria-hidden focusable="false" {...rest}>
      <defs>
        <pattern id={id} width={minor} height={minor} patternUnits="userSpaceOnUse">
          <path d={`M${minor} 0H0V${minor}`} stroke="var(--stone-faint)" strokeWidth={0.5} />
        </pattern>
      </defs>
      <rect data-minor width={width} height={height} fill={`url(#${id})`} />
      <g stroke="var(--stone-faint)" strokeWidth={1}>
        {xs.map((x) => (
          <line key={`x${x}`} data-major="x" x1={x} y1={0} x2={x} y2={height} />
        ))}
        {ys.map((y) => (
          <line key={`y${y}`} data-major="y" x1={0} y1={y} x2={width} y2={y} />
        ))}
      </g>
    </svg>
  );
}
