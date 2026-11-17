import type { EpochMs } from "@/lib/db/types";
import { DAY } from "./time";

/**
 * Urgency is temperature, not alarm (blueprint §G1):
 * >7d neutral, <=7d amber, <=1d coral. Red is reserved for errors.
 */
export type Urgency = "calm" | "near" | "now";

export function urgencyFor(at: EpochMs, now: EpochMs): Urgency {
  const left = at - now;
  if (left <= DAY) return "now";
  if (left <= 7 * DAY) return "near";
  return "calm";
}

/** CSS variable for text/accent in each tier. */
export const URGENCY_COLOR: Record<Urgency, string> = {
  calm: "var(--text-muted)",
  near: "var(--urgency-near)",
  now: "var(--urgency-now)",
};

/** Exam Rail card size by proximity (§C): <=7d large, 8-30d compact, >30d collapsed. */
export type ExamRailSize = "large" | "compact" | "collapsed";

export function examRailSize(startsAt: EpochMs, now: EpochMs): ExamRailSize {
  const days = (startsAt - now) / DAY;
  if (days <= 7) return "large";
  if (days <= 30) return "compact";
  return "collapsed";
}
