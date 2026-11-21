/**
 * Geometry of the Today instrument (components/today/instrument.tsx): a 400×400 viewBox, a
 * 24-hour ring with noon at the top, midnight at the bottom, 06 on the left, 18 on the right.
 */
const C = 200;

/** clock angle (degrees, clockwise from the top) of a moment on `now`'s local day: noon = 0, midnight = 180 */
export function angleOf(ms: number, now: number) {
  const d = new Date(now);
  const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return 180 + ((ms - midnight) / 86_400_000) * 360;
}
export const point = (deg: number, r: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.sin(a), C - r * Math.cos(a)];
};
/** clockwise arc from a0 to a1 (degrees) */
export function arc(a0: number, a1: number, r: number) {
  const sweep = (((a1 - a0) % 360) + 360) % 360;
  const [x0, y0] = point(a0, r);
  const [x1, y1] = point(a0 + Math.min(sweep, 359.99), r);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

