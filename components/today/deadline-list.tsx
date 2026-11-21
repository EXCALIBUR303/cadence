"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { RollingNumber } from "@/components/motion/rolling-number";
import { Segmented } from "@/components/ui/segmented";
import { URGENCY_COLOR } from "@/lib/schedule/urgency";
import { useShell } from "@/lib/shell";
import { LEDGER_FILTERS, applyLedgerFilter, ledgerCounts, ledgerRows, type LedgerFilter, type LedgerRow } from "@/lib/today/ledger";
import type { DeadlineRow } from "@/lib/today/model";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { useTransition } from "@/lib/use-transition";
import { Linked } from "./linked";
import { DeadlineDetailPopover } from "./ribbon-popover";

/** The tick draws for this long, then the row holds a beat before it leaves the list. */
const TICK_S = 0.22;
const STRIKE_MS = 450;
/** How long "marked done · Undo" stays on screen. */
const UNDO_MS = 6000;

const EMPTY: Record<LedgerFilter, string> = {
  All: "Nothing due. Enjoy the quiet.",
  Overdue: "Nothing overdue.",
  "This week": "Nothing due in the next seven days.",
};

/** A checkbox whose tick is drawn on, stroke by stroke. */
function CheckBox({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  const allowed = useMotionAllowed();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={onClick}
      className={`grid size-5 shrink-0 place-items-center rounded-chip border transition-colors ${
        done ? "border-transparent bg-accent text-accent-fg" : "border-border-strong hover:border-accent"
      }`}
    >
      <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <motion.path
          d="m5 12.5 4.5 4.5L19 7.5"
          initial={false}
          animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }}
          transition={allowed ? { duration: TICK_S, ease: "easeOut" } : { duration: 0 }}
        />
      </svg>
    </button>
  );
}

/**
 * Deadlines. Overdue first, then by due time, with All / Overdue / This week filters that
 * show live counts. Ticking one draws the check, strikes the title, then the row collapses and
 * the rest settle. An inline Undo stays for a few seconds: completing is never a one-way door.
 * The row body opens a popover with its details and Edit (the same dialog Schedule uses).
 */
export function DeadlineList({
  deadlines,
  overdue,
  now,
  onComplete,
  onUndo,
}: {
  deadlines: DeadlineRow[];
  overdue: DeadlineRow[];
  now: number;
  onComplete: (id: string) => void;
  onUndo: (id: string) => void;
}) {
  const spring = useTransition("settle");
  const [filter, setFilter] = useState<LedgerFilter>("All");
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

  const complete = (row: LedgerRow) => {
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

  const all = ledgerRows(deadlines, overdue);
  const counts = ledgerCounts(all, now);
  const rows = applyLedgerFilter(all, filter, now);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="deadlines-heading">
      <div className="flex items-baseline justify-between gap-3 px-3">
        <h2 id="deadlines-heading" className="font-mono text-xs uppercase tracking-widest text-text-faint">
          Deadlines <span className="tabular text-text-muted">· <RollingNumber value={counts.All} /></span>
        </h2>
        <Link href="/schedule" className="text-xs text-text-faint transition-colors hover:text-text">
          View all →
        </Link>
      </div>

      {all.length > 0 && (
        <div className="px-1.5">
          <Segmented label="Filter deadlines" size="sm" options={LEDGER_FILTERS} value={filter} onChange={setFilter} format={(f) => `${f} ${counts[f]}`} />
        </div>
      )}

      {rows.length === 0 && !undo ? (
        <div className="flex items-center justify-between gap-3 rounded-card px-3 py-2 text-sm text-text-muted">
          <span>{EMPTY[filter]}</span>
          {filter === "All" && (
            <Link href="/schedule" className="shrink-0 text-xs text-text-faint transition-colors hover:text-text">
              Add one
            </Link>
          )}
        </div>
      ) : (
        <ul className="relative flex flex-col">
          <AnimatePresence mode="popLayout" initial={false}>
            {rows.map((r) => {
              const done = checking.has(r.id);
              const color = r.late ? "var(--urgency-now)" : r.tone === "now" ? "var(--urgency-near)" : URGENCY_COLOR[r.tone];
              return (
                <motion.li
                  key={r.id}
                  layout
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
                  transition={spring}
                  className="rounded-card transition-colors hover:bg-surface-2"
                >
                  <Linked subjectId={r.subjectId} color={r.color} source="ledger" className="flex items-center gap-3 rounded-card px-3 py-2.5">
                    <CheckBox done={done} label={`Mark ${r.title} done`} onClick={() => complete(r)} />
                    <DeadlineDetailPopover row={r} onEdit={(id) => useShell.getState().setEditDeadline(id)}>
                      <button
                        type="button"
                        aria-label={`${r.title}${r.subject ? `, ${r.subject}` : ""}, ${r.late ? "overdue, " : ""}${r.label}. Details`}
                        className={`flex min-w-0 flex-1 items-center gap-3 rounded-chip text-left transition-opacity ${done ? "opacity-50" : ""}`}
                      >
                        <span className="flex min-w-0 flex-1 flex-col text-sm">
                          <span className={`truncate ${done ? "line-through" : ""}`}>{r.title}</span>
                          {r.subject && <span className="truncate text-xs text-text-faint">{r.subject}</span>}
                        </span>
                        <span className="tabular flex shrink-0 flex-col items-end text-xs leading-tight" style={{ color }}>
                          <span>{r.label}</span>
                          {r.late && <span className="text-[11px] uppercase tracking-[0.1em]">overdue</span>}
                        </span>
                      </button>
                    </DeadlineDetailPopover>
                  </Linked>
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
    </section>
  );
}
