/** Shared with the chart summaries, so a chart and its sentence say a duration the same way. */
export { minutesLabel, pct } from "@/lib/analytics/summary";

export const dayLabel = (ms: number, short = false): string => new Date(ms).toLocaleDateString("en-GB", short ? { weekday: "narrow" } : { weekday: "short", day: "numeric", month: "short" });
