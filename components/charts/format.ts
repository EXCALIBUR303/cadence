/** "45 min", "1 h 05 min", "2 h": how long, in words. */
export function minutesLabel(m: number): string {
  const r = Math.round(m);
  if (r < 60) return `${r} min`;
  const h = Math.floor(r / 60);
  const rest = r % 60;
  return rest ? `${h} h ${String(rest).padStart(2, "0")} min` : `${h} h`;
}

/** 0.667 → "67%". */
export const pct = (ratio: number): string => `${Math.round(ratio * 100)}%`;

export const dayLabel = (ms: number, short = false): string => new Date(ms).toLocaleDateString("en-GB", short ? { weekday: "narrow" } : { weekday: "short", day: "numeric", month: "short" });
