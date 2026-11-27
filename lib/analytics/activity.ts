import type { FocusLogEntry } from "@/lib/db/types";
import { dayKey, lastDays, sessionMs, type SessionLike } from "./time";

export type DayActivity = { day: number; key: string; minutes: number; sessions: number };
export type DayFocus = { day: number; key: string; blocks: number; minutes: number };

/** Reading time per local day for the last `days` days (a session belongs to the day it started). */
export function weeklyActivity(sessions: SessionLike[], now: number, days: number, liveId?: string): DayActivity[] {
  const series = lastDays(now, days).map((day) => ({ day, key: dayKey(day), minutes: 0, sessions: 0 }));
  const byKey = new Map(series.map((d) => [d.key, d]));
  for (const s of sessions) {
    const ms = sessionMs(s, now, liveId);
    if (ms <= 0) continue;
    const d = byKey.get(dayKey(s.startedAt));
    if (!d) continue;
    d.minutes += ms / 60_000;
    d.sessions++;
  }
  return series;
}

/** Completed focus blocks per local day for the last `days` days. A stopped-early block adds its minutes but is not a completed block. */
export function focusBlocks(log: Pick<FocusLogEntry, "startedAt" | "minutes" | "completed">[], now: number, days: number): DayFocus[] {
  const series = lastDays(now, days).map((day) => ({ day, key: dayKey(day), blocks: 0, minutes: 0 }));
  const byKey = new Map(series.map((d) => [d.key, d]));
  for (const e of log) {
    const d = byKey.get(dayKey(e.startedAt));
    if (!d) continue;
    d.minutes += e.minutes;
    if (e.completed) d.blocks++;
  }
  return series;
}

/** Total reading time since `from` (ms), counting each session the way every chart does (capped at 4 h; an unfinished one only if it is the live one). */
export function studyTotalMs(sessions: SessionLike[], from: number, now: number, liveId?: string): number {
  let total = 0;
  for (const s of sessions) if (s.startedAt >= from && s.startedAt <= now) total += sessionMs(s, now, liveId);
  return total;
}
