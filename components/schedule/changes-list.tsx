"use client";

import { format } from "date-fns";
import { AnimatePresence } from "motion/react";
import { StaggerItem, StaggerList } from "@/components/motion/stagger";
import { getRepositories } from "@/lib/repositories";
import { useLiveQuery } from "@/lib/repositories/react";
import { upcomingChanges, type ChangeRow } from "@/lib/schedule/changes";
import { formatClock } from "@/lib/schedule/format";
import { toISODate } from "@/lib/schedule/time";
import type { ScheduleData } from "@/lib/schedule/use-schedule-data";
import { useShell } from "@/lib/shell";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { ghostBtn } from "./form-ui";

const TAG: Record<ChangeRow["type"], string> = { cancelled: "Skipped", moved: "Moved", extra: "Extra" };
const TAG_COLOR: Record<ChangeRow["type"], string> = {
  cancelled: "var(--text-faint)",
  moved: "var(--urgency-near)",
  extra: "var(--accent)",
};

/**
 * Under the week grid: every one-off change still to come (PLAN_V2 §3.3). Skipped and moved
 * classes undo; extra classes are removed. The regular week above never changes.
 */
export function ChangesList({ data, now }: { data: ScheduleData; now: number }) {
  const today = toISODate(new Date(now));
  const allowed = useMotionAllowed();
  const exceptions = useLiveQuery((r) => r.slotExceptions.listInRange(today, data.semester.endDate), [today, data.semester.endDate], { cacheKey: "schedule-changes" });
  const rows = exceptions ? upcomingChanges(exceptions, data.slots, data.subjects, today) : [];
  const color = new Map(data.subjects.map((s) => [s.id, `var(--${s.color})`]));

  return (
    <section aria-labelledby="changes-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="changes-title" className="font-mono text-xs uppercase tracking-widest text-text-faint">
            Changes
          </h2>
          <p className="mt-1 text-sm text-text-muted">One-off moves, skips and extra classes. Your usual week above stays the same.</p>
        </div>
        <button type="button" className={ghostBtn} onClick={() => useShell.getState().setQuickAdd("extra")}>
          Extra class…
        </button>
      </div>

      {exceptions && rows.length === 0 ? (
        <p className="rounded-card border border-dashed border-border px-4 py-5 text-sm text-text-muted">
          No changes coming up. Move or skip a class from its popover on Today.
        </p>
      ) : (
        <StaggerList as="ul" className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface-1" aria-label="Upcoming changes">
          <AnimatePresence initial={false}>
            {rows.map((row, i) => (
              <StaggerItem
                as="li"
                key={row.id}
                index={i}
                data-change={row.type}
                exit={allowed ? { opacity: 0, transition: { duration: 0.12 } } : undefined}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3"
              >
                <span className="w-16 shrink-0 font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: TAG_COLOR[row.type] }}>
                  {TAG[row.type]}
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="size-2 shrink-0 rounded-pill" style={{ background: color.get(row.subjectId) }} aria-hidden />
                  <span className="truncate font-medium">{row.subject}</span>
                </span>
                <span className="tabular text-sm text-text-muted">
                  {format(row.start, "EEE d MMM")} · <Times row={row} />
                  {row.room ? ` · ${row.room}` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => void getRepositories().slotExceptions.restore(row.id)}
                  aria-label={`${row.type === "extra" ? "Remove" : "Undo"}: ${TAG[row.type].toLowerCase()} ${row.subject} on ${format(row.start, "EEEE d MMMM")}`}
                  className="ml-auto shrink-0 rounded-pill px-3 py-1 text-xs text-accent transition-colors hover:bg-accent-soft focus-visible:bg-accent-soft"
                >
                  {row.type === "extra" ? "Remove" : "Undo"}
                </button>
              </StaggerItem>
            ))}
          </AnimatePresence>
        </StaggerList>
      )}
    </section>
  );
}

function Times({ row }: { row: ChangeRow }) {
  const span = `${formatClock(row.start)}–${formatClock(row.end)}`;
  if (row.type === "cancelled") return <s>{span}</s>;
  if (row.was) {
    return (
      <>
        <s className="text-text-faint">{formatClock(row.was.start)}</s> → {span}
      </>
    );
  }
  return <>{span}</>;
}
