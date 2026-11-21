"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CheckIcon } from "@/components/shell/icons";
import { Linked } from "./linked";
import { URGENCY_COLOR } from "@/lib/schedule/urgency";
import type { DeadlineRow } from "@/lib/today/model";
import { useTransition } from "@/lib/use-transition";

/** Strike-through plays this long before the row actually leaves the list. */
const STRIKE_MS = 450;
/** How long "marked done · Undo" stays on screen. */
const UNDO_MS = 6000;

/**
 * Deadlines. Ticking one strikes it through, then the row collapses and the rest close
 * the gap (layout spring). An inline Undo stays for a few seconds — completing is
 * never a one-way door.
 */
export function DeadlineList({
  deadlines,
  overdue,
  onComplete,
  onUndo,
}: {
  deadlines: DeadlineRow[];
  overdue: DeadlineRow[];
  onComplete: (id: string) => void;
  onUndo: (id: string) => void;
}) {
  const spring = useTransition("smooth");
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

  const complete = (row: DeadlineRow) => {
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

  const rows = [...overdue.map((r) => ({ ...r, late: true })), ...deadlines.map((r) => ({ ...r, late: false }))];

  return (
    <section className="flex flex-col gap-2" aria-labelledby="deadlines-heading">
      <h2 id="deadlines-heading" className="px-3 font-mono text-xs uppercase tracking-widest text-text-faint">
        Deadlines
      </h2>

      {rows.length === 0 && !undo ? (
        <div className="flex items-center justify-between gap-3 rounded-card px-3 py-2 text-sm text-text-muted">
          <span>Nothing due. Enjoy the quiet.</span>
          <Link href="/schedule" className="shrink-0 text-xs text-text-faint transition-colors hover:text-text">
            Add one
          </Link>
        </div>
      ) : (
        <ul className="relative flex flex-col">
          <AnimatePresence mode="popLayout" initial={false}>
            {rows.map((r) => {
              const done = checking.has(r.id);
              const color = r.late || r.tone === "now" ? "var(--urgency-now)" : URGENCY_COLOR[r.tone];
              return (
                <motion.li
                  key={r.id}
                  layout
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.14 } }}
                  transition={spring}
                  className="rounded-card transition-colors hover:bg-surface-2"
                >
                  <Linked subjectId={r.subjectId} color={r.color} source="ledger" className="flex items-center gap-3 rounded-card px-3 py-2.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={done}
                    aria-label={`Mark ${r.title} done`}
                    onClick={() => complete(r)}
                    className={`grid size-5 shrink-0 place-items-center rounded-chip border transition-colors ${
                      done ? "border-transparent bg-accent text-accent-fg" : "border-border-strong text-transparent hover:border-accent"
                    }`}
                  >
                    <CheckIcon width={13} height={13} />
                  </button>
                  <span className={`flex min-w-0 flex-1 flex-col text-sm transition-opacity ${done ? "opacity-50" : ""}`}>
                    <span className={`truncate ${done ? "line-through" : ""}`}>{r.title}</span>
                    {r.subject && <span className="truncate text-xs text-text-faint">{r.subject}</span>}
                  </span>
                  <span className="tabular shrink-0 text-xs" style={{ color }}>
                    {r.late ? `overdue · ${r.label}` : r.label}
                  </span>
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
            className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface-1 px-3 py-2 text-sm"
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
