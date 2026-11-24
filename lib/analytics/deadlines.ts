import type { Deadline } from "@/lib/db/types";
import { addDays } from "date-fns";
import { dayKey, lastDays } from "./time";

export type DayLoad = { day: number; key: string; /** pending, due that day (and not yet past) */ due: number; /** pending and already past (today only) */ overdue: number; /** finished, due that day */ done: number };
export type DeadlineLoad = { days: DayLoad[]; /** pending deadlines from before today */ overdueEarlier: number };

/** What is due over the next `days` days (today first), and how much is already late. */
export function deadlineLoad(deadlines: Pick<Deadline, "dueAt" | "done">[], now: number, days: number): DeadlineLoad {
  const first = lastDays(now, 1)[0];
  const series: DayLoad[] = Array.from({ length: Math.max(0, days) }, (_, i) => {
    const day = addDays(first, i).getTime();
    return { day, key: dayKey(day), due: 0, overdue: 0, done: 0 };
  });
  const byKey = new Map(series.map((d) => [d.key, d]));
  let overdueEarlier = 0;
  for (const d of deadlines) {
    if (!d.done && d.dueAt < first) {
      overdueEarlier++;
      continue;
    }
    const bucket = byKey.get(dayKey(d.dueAt));
    if (!bucket) continue;
    if (d.done) bucket.done++;
    else if (d.dueAt < now) bucket.overdue++;
    else bucket.due++;
  }
  return { days: series, overdueEarlier };
}
