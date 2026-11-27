"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CheckBox } from "@/components/today/check-box";
import { useTransition } from "@/lib/use-transition";
import type { TaskList, TaskRow, TaskTone } from "@/lib/today/tasks";
import { Tile, TileEmpty } from "./tile";

const TONE: Record<TaskTone, { color: string; bg: string }> = {
  now: { color: "var(--urgency-now)", bg: "color-mix(in oklab, var(--urgency-now) 12%, transparent)" },
  near: { color: "var(--urgency-near)", bg: "color-mix(in oklab, var(--urgency-near) 14%, transparent)" },
  faint: { color: "var(--text-muted)", bg: "transparent" },
};
const STRIKE_MS = 450;
const UNDO_MS = 6000;

/**
 * Today's tasks: real deadlines and exams, sorted by urgency, with a chip that says what the dates
 * say and nothing more (there is no priority in Cadence, so none is invented). A deadline's
 * checkbox completes it with the same 6-second Undo as the Ledger; an exam row opens its next PDF
 * to revise. On another day the list is read-only: no checkbox, no Undo.
 */
export function TasksTile({
  tasks,
  readOnly = false,
  dayLabel,
  onComplete,
  onUndo,
  span,
}: {
  tasks: TaskList;
  readOnly?: boolean;
  /** "Tomorrow", "Fri 27 Nov": the title says which day when it is not today */
  dayLabel?: string;
  onComplete: (id: string) => void;
  onUndo: (id: string) => void;
  span?: string;
}) {
  const spring = useTransition("settle");
  const [checking, setChecking] = useState<Set<string>>(new Set());
  const [undo, setUndo] = useState<{ id: string; title: string } | null>(null);
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  useEffect(() => {
    const live = timers.current;
    return () => live.forEach(clearTimeout);
  }, []);
  useEffect(() => {
    if (!undo) return;
    const id = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [undo]);

  const complete = (row: TaskRow) => {
    if (checking.has(row.id)) return;
    setChecking((s) => new Set(s).add(row.id));
    const t = setTimeout(() => {
      timers.current.delete(t);
      onComplete(row.id);
      setUndo({ id: row.id, title: row.title });
      setChecking((s) => {
        const n = new Set(s);
        n.delete(row.id);
        return n;
      });
    }, STRIKE_MS);
    timers.current.add(t);
  };

  const title = readOnly ? `${dayLabel ?? "That day"} · ${tasks.total} ${tasks.total === 1 ? "task" : "tasks"}` : `Today · ${tasks.total} ${tasks.total === 1 ? "task" : "tasks"}`;
  return (
    <Tile title={title} testId="tasks" span={span} action={tasks.total > tasks.rows.length || !readOnly ? { label: "View all →", href: "/schedule" } : undefined}>
      {tasks.rows.length === 0 && !undo ? (
        <TileEmpty>{readOnly ? "Nothing falls on this day." : "Nothing due this week."}</TileEmpty>
      ) : (
        <ul className="flex flex-col" aria-label="Tasks by urgency">
          <AnimatePresence mode="popLayout" initial={false}>
            {tasks.rows.map((r) => {
              const done = checking.has(r.id);
              const tone = TONE[r.chip.tone];
              return (
                <motion.li
                  key={r.id}
                  layout
                  data-task={r.id}
                  data-task-chip={r.chip.label}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
                  transition={spring}
                  className="flex items-center gap-3 rounded-card px-1 py-2"
                >
                  {!readOnly && r.completable ? (
                    <CheckBox done={done} label={`Complete ${r.title}`} onClick={() => complete(r)} />
                  ) : (
                    <span aria-hidden className="size-5 shrink-0 rounded-chip border border-dashed border-border-strong" style={{ borderColor: r.color }} />
                  )}
                  <span className={`flex min-w-0 flex-1 flex-col text-sm transition-opacity ${done ? "opacity-50" : ""}`}>
                    {r.href && !readOnly ? (
                      <Link href={r.href} className={`truncate hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center ${done ? "line-through" : ""}`}>{r.title}</Link>
                    ) : (
                      <span className={`truncate ${done ? "line-through" : ""}`}>{r.title}</span>
                    )}
                    {r.subject && <span className="truncate text-xs text-text-faint">{r.subject}</span>}
                  </span>
                  <span className="tabular shrink-0 whitespace-nowrap rounded-pill px-2 py-0.5 text-[11px] font-medium" style={{ color: tone.color, background: tone.bg, border: r.chip.tone === "faint" ? "1px solid var(--border)" : undefined }}>
                    {r.chip.label}
                  </span>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
      <AnimatePresence>
        {undo && (
          <motion.div
            key={undo.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={spring}
            role="status"
            className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface-2 px-3 py-2 text-sm"
          >
            <span className="min-w-0 truncate text-text-muted">{undo.title} marked done</span>
            <button
              type="button"
              onClick={() => {
                onUndo(undo.id);
                setUndo(null);
              }}
              className="shrink-0 rounded-pill px-3 py-1 text-xs text-accent transition-colors hover:bg-accent-soft"
            >
              Undo
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </Tile>
  );
}
