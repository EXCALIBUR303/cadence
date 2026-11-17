import { differenceInCalendarDays } from "date-fns";
import type { EpochMs } from "@/lib/db/types";
import { DAY, HOUR, MINUTE } from "./time";

export type UntilUnit = "min" | "h" | "d";

export interface UntilParts {
  /** The headline number (what a RollingNumber shows). */
  value: number;
  unit: UntilUnit;
  /** Optional smaller number to show after it, e.g. "2h 15m" → { value: 2, unit: "h", rest: 15 }. */
  rest?: number;
  /** True when the target is within the minute (show "now"). */
  now: boolean;
}

/**
 * Break "time until" into display parts. The unit steps down as the target
 * approaches, so the Pulse reads "3d" → "5h" → "42 min" → "now".
 *   >= 48h        → days
 *   >= 60 min     → hours (+ minutes remainder when < 6h)
 *   >= 1 min      → minutes
 *   < 1 min       → now
 */
export function untilParts(target: EpochMs, now: EpochMs): UntilParts {
  const ms = Math.max(0, target - now);
  if (ms < MINUTE) return { value: 0, unit: "min", now: true };
  if (ms >= 2 * DAY) return { value: Math.floor(ms / DAY), unit: "d", now: false };
  if (ms >= HOUR) {
    const h = Math.floor(ms / HOUR);
    const m = Math.floor((ms % HOUR) / MINUTE);
    return { value: h, unit: "h", rest: h < 6 ? m : undefined, now: false };
  }
  return { value: Math.ceil(ms / MINUTE), unit: "min", now: false };
}

/** Plain-text version for aria-labels, titles and tests: "14 min", "2h 15m", "3d", "now". */
export function formatUntil(target: EpochMs, now: EpochMs): string {
  const p = untilParts(target, now);
  if (p.now) return "now";
  if (p.unit === "min") return `${p.value} min`;
  if (p.unit === "h") return p.rest !== undefined ? `${p.value}h ${p.rest}m` : `${p.value}h`;
  return `${p.value}d`;
}

/** "08:51" in the user's locale-agnostic 24h style. */
export function formatClock(ms: EpochMs): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export interface CountdownPart {
  value: number;
  unit: "d" | "h" | "m";
  /** zero-pad to this many digits */
  pad: number;
}

/**
 * Parts for a big countdown. The two most significant units show, stepping down as the
 * target nears: "03d 05h" → "05h 12m" (final day) → "42m" (final hour) → [] when due.
 */
export function countdownParts(target: EpochMs, now: EpochMs): CountdownPart[] {
  const ms = Math.max(0, target - now);
  if (ms < MINUTE) return [];
  const d = Math.floor(ms / DAY);
  const h = Math.floor((ms % DAY) / HOUR);
  const m = Math.floor((ms % HOUR) / MINUTE);
  if (d >= 1) return [{ value: d, unit: "d", pad: 2 }, { value: h, unit: "h", pad: 2 }];
  if (h >= 1) return [{ value: h, unit: "h", pad: 2 }, { value: m, unit: "m", pad: 2 }];
  return [{ value: m, unit: "m", pad: 2 }];
}

/**
 * Exam countdowns: calendar days once it is 2+ days away (so "Fri" is "3d" all day
 * Tuesday, matching Today and the Subjects grid), the finer "5h 20m" style below that.
 */
export function formatExamUntil(target: EpochMs, now: EpochMs): string {
  const days = differenceInCalendarDays(target, now);
  return days >= 2 ? `${days}d` : formatUntil(target, now);
}
