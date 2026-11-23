"use client";

import { motion } from "motion/react";
import { useId } from "react";
import type { SlotKind, Subject, TimetableSlot } from "@/lib/db/types";
import { staggerDelay, tweens } from "@/lib/motion";
import { rowOverlaps, rowProblem, rowWhen, type ReviewRow, type RowSubject } from "@/lib/schedule/review";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { inputCls } from "./form-ui";

const KINDS: Array<{ id: SlotKind; label: string }> = [
  { id: "lecture", label: "Lecture" },
  { id: "lab", label: "Lab" },
  { id: "tutorial", label: "Tutorial" },
  { id: "studio", label: "Studio" },
  { id: "other", label: "Other" },
];

/** The view-transition name a ticked weekly row shares with the slot it becomes. */
export const flyName = (id: string) => `slot-fly-${id}`;

/**
 * The review table (PLAN_V2 §3.7): proposed classes, from a calendar file now and from a photo
 * in stage 11. Nothing is written here; each row says when, what the source called it, and lets
 * the student set its subject and kind or leave it out. Rows cascade in; leaving one out draws a
 * line through it (PLAN_V2_MOTION §4). `naming` puts each ticked weekly row's view-transition
 * name on, for the moment it flies into its slot.
 */
export function ReviewTable({
  rows,
  onChange,
  subjects,
  slots,
  naming = false,
}: {
  rows: ReviewRow[];
  onChange: (rows: ReviewRow[]) => void;
  subjects: Subject[];
  slots: TimetableSlot[];
  naming?: boolean;
}) {
  const allowed = useMotionAllowed();
  const uid = useId();
  const set = (id: string, patch: Partial<ReviewRow>) => onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const nameOf = (id: string) => subjects.find((s) => s.id === id)?.name ?? "another class";

  return (
    <div className="flex flex-col">
      <div aria-hidden className="hidden grid-cols-[2.25rem_9rem_minmax(0,1fr)_13rem_8.5rem] gap-3 border-b border-border px-3 pb-2 font-mono text-[11px] uppercase tracking-widest text-text-faint lg:grid">
        <span>Add</span>
        <span>When</span>
        <span>From the file</span>
        <span>Subject</span>
        <span>Kind</span>
      </div>
      <ul className="flex flex-col" aria-label="Classes found">
        {rows.map((r, i) => {
          const problem = rowProblem(r, rows, slots);
          const overlaps = r.include && r.subject ? rowOverlaps(r, slots) : [];
          const time = `${r.start}–${r.end}`;
          const when = rowWhen(r);
          const notes = [...r.notes, ...overlaps.slice(0, 1).map((s) => `Overlaps ${nameOf(s.subjectId)} ${s.start}–${s.end}`)];
          const describedBy = `${uid}-${r.id}-note`;
          const fly = naming && r.include && r.type === "weekly";
          return (
            <motion.li
              key={r.id}
              data-review-row={r.id}
              data-day={r.dayOfWeek}
              data-start={r.start}
              data-end={r.end}
              data-included={r.include ? "" : undefined}
              initial={allowed ? { opacity: 0, y: 8 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={allowed ? { ...tweens.ink, duration: 0.32, delay: staggerDelay(i) } : { duration: 0 }}
              className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 gap-y-2 border-b border-border px-3 py-3 last:border-b-0 lg:grid-cols-[2.25rem_9rem_minmax(0,1fr)_13rem_8.5rem] lg:items-center"
              style={fly ? ({ viewTransitionName: flyName(r.id), viewTransitionClass: "slot-fly" } as React.CSSProperties) : undefined}
            >
              <span className="flex items-start pt-0.5 lg:items-center lg:pt-0">
                <input
                  type="checkbox"
                  checked={r.include}
                  onChange={(e) => set(r.id, { include: e.target.checked })}
                  aria-label={`Add ${r.label}, ${when} ${time}`}
                  aria-describedby={notes.length || problem ? describedBy : undefined}
                  className="size-[18px] accent-[var(--accent)]"
                />
              </span>

              {/* when + what the file said; struck through when left out */}
              <div className="relative min-w-0 lg:contents">
                <div className={`relative flex w-fit min-w-0 max-w-full flex-col transition-colors lg:col-start-2 ${r.include ? "" : "text-text-muted"}`}>
                  <span className="relative w-fit text-sm">
                    {when}
                    <Strike on={!r.include} allowed={allowed} />
                  </span>
                  <span className="tabular text-xs text-text-muted">
                    {time}
                    {r.weekFilter !== "all" ? ` · ${r.weekFilter} weeks` : ""}
                  </span>
                </div>
                <div className={`relative mt-1 flex w-fit min-w-0 max-w-full flex-col transition-colors lg:col-start-3 lg:mt-0 ${r.include ? "" : "text-text-muted"}`}>
                  <span data-review-label className="relative max-w-full truncate text-sm font-medium" title={r.label}>
                    {r.label}
                    <Strike on={!r.include} allowed={allowed} />
                  </span>
                  {(r.room || r.type === "extra") && (
                    <span className="truncate text-xs text-text-muted">
                      {[r.type === "extra" ? "Extra class" : null, r.room].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </div>
              </div>

              <div className="col-span-2 grid min-w-0 grid-cols-[minmax(0,1fr)_7rem] gap-2 lg:contents">
                <label className="flex min-w-0 flex-col gap-1 lg:col-start-4">
                  <span className="sr-only">Subject for {r.label}</span>
                  <select
                    value={r.subject}
                    disabled={!r.include}
                    onChange={(e) => set(r.id, { subject: e.target.value as RowSubject })}
                    aria-invalid={problem === "Choose its subject" ? true : undefined}
                    className={`${inputCls} !h-9 disabled:opacity-55`}
                  >
                    <option value="">Choose a subject…</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                    <option value={`new:${r.name}`}>New subject: {r.name}</option>
                  </select>
                  {r.include && r.matched?.confidence === "medium" && r.subject === r.matched.subjectId && <span className="text-[11px] text-text-faint">Best guess: check it</span>}
                </label>
                <label className="flex min-w-0 flex-col lg:col-start-5">
                  <span className="sr-only">Kind of class for {r.label}</span>
                  <select value={r.kind} disabled={!r.include} onChange={(e) => set(r.id, { kind: e.target.value as SlotKind })} className={`${inputCls} !h-9 disabled:opacity-55`}>
                    {KINDS.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {(notes.length > 0 || problem) && (
                <p id={describedBy} className="col-span-2 text-xs lg:col-span-4 lg:col-start-2">
                  {problem && <span className="text-urgency-now">{problem}. </span>}
                  <span className="text-text-muted">{notes.join(" · ")}</span>
                </p>
              )}
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

/** The line drawn through a row that's left out: grows from the left, and back. */
function Strike({ on, allowed }: { on: boolean; allowed: boolean }) {
  return (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute left-0 right-0 top-[55%] h-px origin-left bg-text-muted"
      initial={false}
      animate={{ scaleX: on ? 1 : 0 }}
      transition={allowed ? { duration: 0.28, ease: [0.16, 1, 0.3, 1] } : { duration: 0 }}
    />
  );
}
