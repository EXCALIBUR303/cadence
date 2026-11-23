"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { IcsError, parseIcs } from "@/lib/schedule/ics";
import { rowsFromEvents, type ReviewRow, type ReviewSummary } from "@/lib/schedule/review";
import type { ScheduleData } from "@/lib/schedule/use-schedule-data";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { ghostBtn } from "./form-ui";
import { plural, ReviewFooter, useReviewCommit } from "./review-commit";
import { ReviewTable } from "./review-table";

const MAX_BYTES = 5 * 1024 * 1024;

type Found = { file: string; rows: ReviewRow[]; summary: ReviewSummary };

/**
 * "Import calendar file (.ics)" (PLAN_V2 §3.7, PLAN_V2_MOTION §4). The file is read on this
 * device. Its weekly events become proposals in the review table; confirming writes the ticked
 * ones in one transaction, and each flies into its slot in the week below (a shared
 * view-transition name per slot, set only for that moment).
 */
export function IcsImport({
  data,
  onClose,
  onFly,
  onDone,
}: {
  data: ScheduleData;
  onClose: () => void;
  /** names the new slots in the week for the flight (an empty list clears them) */
  onFly: (ids: string[]) => void;
  /** after confirming: a sentence for the status line */
  onDone: (message: string) => void;
}) {
  const allowed = useMotionAllowed();
  const fileRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);

  const read = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > MAX_BYTES) return setError("That file is too big to be a timetable (over 5 MB).");
    try {
      const cal = parseIcs(await file.text());
      const out = rowsFromEvents(cal.events, { semester: data.semester, subjects: data.subjects, slots: data.slots, makeId: () => crypto.randomUUID() });
      if (out.rows.length === 0) {
        return setError(
          cal.events.length === 0
            ? "There are no events in that file."
            : `None of its ${plural(cal.events.length, "event", "events")} is a weekly class in this semester (${data.semester.startDate} to ${data.semester.endDate}).`,
        );
      }
      setFound({ file: file.name, ...out });
    } catch (e) {
      setError(e instanceof IcsError ? e.message : "Couldn’t read that file.");
    }
  };

  const commit = useReviewCommit({ data, onClose, onFly, onDone });
  const shownError = error ?? commit.error;

  return (
    <section aria-label="Import a calendar file" className="flex flex-col gap-4 rounded-card border border-border bg-surface-1 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-text-faint">Import calendar file</p>
          <p className="mt-1 max-w-prose text-sm text-text-muted">
            Export your timetable from Google Calendar, Outlook or your university portal as an .ics file. It’s read on this device; nothing is uploaded, and nothing is added until you confirm.
          </p>
        </div>
        <button type="button" aria-label="Close import" onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-pill text-text-faint hover:bg-surface-2 hover:text-text">
          <span aria-hidden>✕</span>
        </button>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".ics,text/calendar"
        className="sr-only"
        aria-label="Choose a calendar file"
        onChange={(e) => {
          void read(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <div style={{ perspective: 900 }}>
        <AnimatePresence mode="wait" initial={false}>
          {!found ? (
            <motion.div
              key="drop"
              className="ics-drop relative grid min-h-32 place-items-center rounded-card px-4 py-6 text-center"
              data-over={over ? "" : undefined}
              onDragEnter={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "copy";
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                void read(e.dataTransfer.files?.[0]);
              }}
              exit={allowed ? { rotateX: -90, opacity: 0, transition: { duration: 0.14, ease: [0.32, 0, 0.67, 0] } } : { opacity: 0, transition: { duration: 0.1 } }}
            >
              <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <rect className="ics-drop-border" x="1" y="1" rx="15" style={{ width: "calc(100% - 2px)", height: "calc(100% - 2px)" }} />
              </svg>
              <div className="relative flex flex-col items-center gap-2">
                <p className="text-sm">{over ? "Drop it to read it" : "Drop an .ics file here"}</p>
                <button type="button" className={ghostBtn} onClick={() => fileRef.current?.click()}>
                  Choose a file
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="found"
              initial={allowed ? { rotateX: 90, opacity: 0 } : { opacity: 0 }}
              animate={{ rotateX: 0, opacity: 1 }}
              transition={allowed ? { type: "spring", stiffness: 300, damping: 26 } : { duration: 0.12 }}
              className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface-2 px-4 py-3"
              style={{ transformOrigin: "50% 0%" }}
            >
              <p className="text-sm" role="status">
                Found <span className="font-medium">{plural(found.summary.weekly, "weekly class")}</span>
                {found.summary.extra ? ` and ${plural(found.summary.extra, "extra class")}` : ""} in <span className="font-medium">{found.file}</span>
                {found.summary.leftOut ? <span className="text-text-muted"> · {plural(found.summary.leftOut, "other event", "other events")} left out (all-day, cancelled, not weekly, or not a class)</span> : null}
              </p>
              <button type="button" className={`${ghostBtn} !py-1.5`} onClick={() => fileRef.current?.click()}>
                Another file
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {shownError && (
        <p role="alert" className="text-sm text-urgency-now">
          {shownError}
        </p>
      )}

      {found && (
        <>
          <ReviewTable rows={found.rows} onChange={(next) => setFound({ ...found, rows: next })} subjects={data.subjects} slots={data.slots} naming={commit.naming} />
          <ReviewFooter rows={found.rows} slots={data.slots} busy={commit.busy} onCancel={onClose} onConfirm={() => void commit.confirm(found.rows, found.file)} />
        </>
      )}
    </section>
  );
}
