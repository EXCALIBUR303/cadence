import type { FocusLogEntry, StudySession } from "@/lib/db/types";

/**
 * A believable stretch of study, for the dev seeds only (`/dev/pulse`, `?demo=` and the chart
 * pages): reading sessions and focus blocks over the last `days` days, ending today. Deterministic
 * (the same inputs always give the same rows), so tests can check the charts against it. Anything
 * made from it is dev data and never reaches a production user.
 *
 * The shape is meant to exercise the charts: heavier weekdays, a quiet weekend, a few empty days,
 * and a streak running into today.
 */
export function buildStudyHistory(input: { noon: number; days: number; materialIds: string[]; subjectIds?: string[] }): { sessions: StudySession[]; focus: FocusLogEntry[] } {
  const { noon, days, materialIds } = input;
  const sessions: StudySession[] = [];
  const focus: FocusLogEntry[] = [];
  if (materialIds.length === 0 || days <= 0) return { sessions, focus };
  const base = new Date(noon);
  const hash = (n: number) => {
    const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  let nSession = 0;
  let nFocus = 0;
  for (let back = days - 1; back >= 0; back--) {
    const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() - back);
    const dow = day.getDay(); // 0 Sunday
    const idle = (back > 2 && hash(back * 3.1) < 0.18) || (dow === 0 && back > 2 && hash(back) < 0.6); // a few empty days, most Sundays
    if (idle) continue;
    const count = 1 + Math.floor(hash(back * 7.7) * (dow === 6 || dow === 0 ? 2 : 3)); // 1-3 sessions on weekdays
    for (let k = 0; k < count; k++) {
      const hour = 9 + Math.floor(hash(back * 5 + k) * 11); // 09:00-19:59
      const startedAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, Math.floor(hash(back + k * 9) * 50)).getTime();
      const minutes = 12 + Math.floor(hash(back * 2.3 + k) * 58); // 12-69
      const materialId = materialIds[(back + k) % materialIds.length];
      sessions.push({
        id: `demo-s-${++nSession}`,
        materialId,
        startedAt: Math.min(startedAt, noon - 60_000 * 5), // nothing in the future of "now"
        endedAt: Math.min(startedAt + minutes * 60_000, noon - 60_000),
        pagesViewed: [1 + Math.floor(hash(back + k) * 40)],
        focusBlocks: 0,
      });
      if (hash(back * 1.9 + k) < 0.45) {
        const full = hash(back + k * 4.4) < 0.8;
        const m = full ? 25 : 8 + Math.floor(hash(back * 6 + k) * 12);
        const at = startedAt + 60_000;
        focus.push({ id: `demo-f-${++nFocus}`, startedAt: Math.min(at, noon - 120_000), endedAt: Math.min(at + m * 60_000, noon - 60_000), minutes: m, materialId, completed: full });
      }
    }
  }
  return { sessions, focus };
}
