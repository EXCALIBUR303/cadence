"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { getRepositories } from "@/lib/repositories";
import { planImport, rowProblem, type ReviewRow } from "@/lib/schedule/review";
import type { ScheduleData } from "@/lib/schedule/use-schedule-data";
import { subjectColorAt } from "@/lib/seeds/catalog";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { ghostBtn, primaryBtn } from "./form-ui";

export const plural = (n: number, one: string, many = `${one}es`) => `${n} ${n === 1 ? one : many}`;

export interface CommitHandlers {
  data: ScheduleData;
  onClose: () => void;
  /** names the new slots in the week for the flight (an empty list clears them) */
  onFly: (ids: string[]) => void;
  /** after confirming: a sentence for the status line */
  onDone: (message: string) => void;
}

/**
 * Confirming a review table, for every source (calendar file, photo): plan the writes, write them
 * in one transaction, and fly each ticked row into its new slot (a shared view-transition name,
 * set only for that moment). With reduced motion, or without view transitions, it just writes.
 */
export function useReviewCommit({ data, onClose, onFly, onDone }: CommitHandlers) {
  const allowed = useMotionAllowed();
  const [naming, setNaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async (rows: ReviewRow[], source: string) => {
    const ticked = rows.filter((r) => r.include);
    if (busy || ticked.length === 0 || ticked.some((r) => rowProblem(r, rows, data.slots))) return;
    setBusy(true);
    setError(null);
    let plan;
    try {
      plan = planImport(rows, { semesterId: data.semester.id, subjects: data.subjects, slots: data.slots, makeId: () => crypto.randomUUID(), colorAt: subjectColorAt, now: Date.now() });
    } catch (e) {
      setBusy(false);
      return setError(e instanceof Error ? e.message : "Couldn’t add those classes.");
    }
    const weekly = ticked.filter((r) => r.type === "weekly").length;
    const extra = ticked.length - weekly;
    const ids = plan.slots.map((s) => s.id);
    const message = `Added ${[weekly ? plural(weekly, "class") : null, extra ? plural(extra, "extra class") : null].filter(Boolean).join(" and ")} from ${source}.`;
    const write = () => getRepositories().slots.importPlan(plan);
    const failed = () => {
      setBusy(false);
      setError("Couldn’t add those classes; nothing was changed.");
    };

    const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<void>; updateCallbackDone: Promise<void> } };
    if (!allowed || !doc.startViewTransition || ids.length === 0 || document.visibilityState !== "visible") {
      try {
        await write();
        onDone(message);
        onClose();
      } catch {
        failed();
      }
      return;
    }

    // each ticked row hands its name to its new slot: old snapshot = the rows, new = the week
    flushSync(() => setNaming(true));
    const t = doc.startViewTransition(async () => {
      await write();
      await until(() => ids.every((id) => document.querySelector(`[data-slot-id="${id}"]`)), 2000);
      flushSync(() => {
        onFly(ids);
        onDone(message);
        onClose();
      });
    });
    try {
      await t.updateCallbackDone;
    } catch {
      flushSync(() => setNaming(false));
      return failed();
    }
    t.finished.finally(() => onFly([]));
  };

  return { naming, busy, error, setError, confirm };
}

/** The review table's footer: what still needs attention, Cancel, and the confirm button that says what it adds. */
export function ReviewFooter({ rows, slots, busy, onCancel, onConfirm }: { rows: ReviewRow[]; slots: ScheduleData["slots"]; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const ticked = rows.filter((r) => r.include);
  const problems = ticked.filter((r) => rowProblem(r, rows, slots) !== null).length;
  const weekly = ticked.filter((r) => r.type === "weekly").length;
  const extra = ticked.length - weekly;
  const label =
    ticked.length === 0 ? "Nothing ticked" : [weekly ? `Add ${plural(weekly, "class")}` : null, extra ? `${weekly ? "and" : "Add"} ${plural(extra, "extra class")}` : null].filter(Boolean).join(" ");
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3">
      {problems > 0 && <p className="mr-auto text-sm text-urgency-now">{problems === 1 ? "1 row needs attention" : `${problems} rows need attention`}</p>}
      <button type="button" className={ghostBtn} onClick={onCancel}>
        Cancel
      </button>
      <button type="button" className={primaryBtn} disabled={problems > 0 || ticked.length === 0 || busy} onClick={onConfirm}>
        {label}
      </button>
    </div>
  );
}

/** Resolves once `ok()` holds, or after `ms` anyway. */
function until(ok: () => boolean, ms: number): Promise<void> {
  const end = performance.now() + ms;
  return new Promise((resolve) => {
    const tick = () => (ok() || performance.now() > end ? resolve() : setTimeout(tick, 16));
    tick();
  });
}
