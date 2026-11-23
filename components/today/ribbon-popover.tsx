"use client";

import * as Popover from "@radix-ui/react-popover";
import { format } from "date-fns";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { useMediaQuery } from "@/lib/use-media-query";
import { clashes, parseClassTime } from "@/lib/schedule/changes";
import { atTime } from "@/lib/schedule/time";
import { formatClock } from "@/lib/schedule/format";
import { subjectHref } from "@/lib/routes";
import type { StripClass } from "@/lib/today/model";

const KIND_LABEL: Record<string, string> = { lecture: "Lecture", lab: "Lab", tutorial: "Tutorial", studio: "Studio", other: "Class" };

const surface = "surface-pop z-50 w-[19rem] max-w-[calc(100vw-1.5rem)] rounded-card border border-border-strong bg-surface-3 p-4 shadow-elev-3 outline-none";
const action =
  "flex w-full items-center justify-between gap-3 rounded-chip px-3 py-2 text-left text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text focus-visible:bg-surface-2";

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 text-sm">
      <dt className="w-14 shrink-0 font-mono text-[11px] uppercase tracking-[0.14em] text-text-faint">{label}</dt>
      <dd className="min-w-0 text-text-muted">{children}</dd>
    </div>
  );
}

export type ClassTime = { start: string; end: string; room?: string };
/** "Move today's class…": the slot and date, and the new time for that date only. */
export type MoveClass = (slotId: string, date: string, time: ClassTime) => void;

/**
 * A class from the Ribbon or the instrument: what it is, where, and what you can do with it:
 * skip today or move it to another time today (both undoable, right here), open the subject,
 * or edit the timetable. A moved class says so and offers Undo; an extra class offers Remove.
 * The trigger is whatever you pass as `children` (a block, an arc): this only owns the popover.
 */
export function ClassPopover({
  cls,
  open,
  onOpenChange,
  onSkip,
  onRestore,
  onMove,
  day = [],
  children,
}: {
  cls: StripClass;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSkip: (slotId: string, date: string) => void;
  onRestore: (exceptionId: string) => void;
  onMove?: MoveClass;
  /** the other classes that day: the move form warns when the new time overlaps one */
  day?: StripClass[];
  children: React.ReactNode;
}) {
  const [moving, setMoving] = useState(false);
  const moveButton = useRef<HTMLButtonElement>(null);
  // the popover can be closed from outside (another block opening): come back to its first face
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) setMoving(false);
  }
  const skipped = cls.status === "cancelled";
  const extra = cls.status === "extra";
  const moved = cls.status === "moved";
  const canChange = !!cls.slotId && !!cls.date && !extra;
  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        if (!o) setMoving(false);
        onOpenChange(o);
      }}
    >
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="bottom" align="start" sideOffset={8} collisionPadding={12} className={surface}>
          <div className="flex items-start justify-between gap-3">
            <p className="flex min-w-0 items-start gap-2.5 font-display text-[1.3rem] leading-tight" style={{ fontWeight: 450 }}>
              <span className="mt-[0.5em] size-2.5 shrink-0 rounded-pill" style={{ background: cls.color }} aria-hidden />
              <span className="min-w-0 break-words">{cls.title}</span>
            </p>
            <span className="shrink-0 rounded-pill border border-border-strong px-2 py-0.5 text-xs text-text-muted">{KIND_LABEL[cls.kind ?? "other"] ?? "Class"}</span>
          </div>

          {moving && onMove && cls.slotId && cls.date ? (
            <MoveForm
              cls={cls}
              day={day}
              onCancel={() => {
                setMoving(false);
                // the form's Back button unmounts with it: keep focus inside the popover
                requestAnimationFrame(() => moveButton.current?.focus());
              }}
              onSave={(time) => {
                onMove(cls.slotId!, cls.date!, time);
                setMoving(false);
                onOpenChange(false);
              }}
            />
          ) : (
            <>
              <dl className="mt-3 flex flex-col gap-1.5">
                <Detail label="When">
                  <span className="tabular whitespace-nowrap">
                    {format(cls.start, "EEE d MMM")} · {formatClock(cls.start)}–{formatClock(cls.end)}
                  </span>
                </Detail>
                {cls.room && <Detail label="Room">{cls.room}</Detail>}
                {cls.faculty && <Detail label="Faculty">{cls.faculty}</Detail>}
                {cls.batch && <Detail label="Batch">{cls.batch}</Detail>}
              </dl>

              <div className="mt-3 flex flex-col gap-0.5 border-t border-border pt-2">
                {(skipped || moved || extra) && (
                  <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm" role="status">
                    <span className="text-text-muted">
                      {skipped ? "Skipped. Pulse won\u2019t remind you." : moved ? "Moved, for today only." : "An extra class, just this once."}
                    </span>
                    {cls.exceptionId && (
                      <button
                        type="button"
                        onClick={() => onRestore(cls.exceptionId!)}
                        className="shrink-0 rounded-pill px-3 py-1 text-xs text-accent transition-colors hover:bg-accent-soft focus-visible:bg-accent-soft"
                      >
                        {extra ? "Remove" : "Undo"}
                      </button>
                    )}
                  </div>
                )}
                {canChange && !skipped && (
                  <button type="button" className={action} onClick={() => onSkip(cls.slotId!, cls.date!)}>
                    Skipping today
                  </button>
                )}
                {canChange && onMove && (
                  <button ref={moveButton} type="button" className={action} onClick={() => setMoving(true)}>
                    {moved ? "Move it again\u2026" : "Move today\u2019s class\u2026"}
                  </button>
                )}
                <Link href={subjectHref(cls.subjectId)} className={action}>
                  Open subject
                </Link>
                <Link href="/schedule" className={action}>
                  Edit in Schedule
                </Link>
              </div>
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const field = "h-9 w-full rounded-chip border border-border bg-surface-1 px-2.5 text-sm text-text outline-none transition-colors hover:border-border-strong focus:border-accent aria-[invalid=true]:border-urgency-now";

/** The popover's second face: the class's new time and room, for this date only. */
function MoveForm({ cls, day, onSave, onCancel }: { cls: StripClass; day: StripClass[]; onSave: (t: ClassTime) => void; onCancel: () => void }) {
  const uid = useId();
  // on a touch screen, focusing a time field opens the system's wheel over the whole form, before the
  // student has read it (stage 12, iOS Simulator): focus it only where there's a mouse and a keyboard
  const touch = useMediaQuery("(pointer: coarse)");
  const [form, setForm] = useState({ start: format(cls.start, "HH:mm"), end: format(cls.end, "HH:mm"), room: cls.room ?? "" });
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const proposed = parseClassTime(form);
  const clash =
    proposed.ok && cls.date ? clashes(atTime(cls.date, proposed.value.start), atTime(cls.date, proposed.value.end), day, cls.id) : [];
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setError(null);
  };
  return (
    <form
      className="mt-3 flex flex-col gap-3"
      aria-label={`Move ${cls.title} on ${format(cls.start, "EEEE d MMMM")}`}
      onSubmit={(e) => {
        e.preventDefault();
        const r = parseClassTime(form);
        if (!r.ok) return setError({ text: r.error, field: r.field });
        onSave(r.value);
      }}
    >
      <p className="text-sm text-text-muted">
        New time for {format(cls.start, "EEE d MMM")}. Your usual week stays as it is.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 font-mono text-[11px] uppercase tracking-[0.14em] text-text-faint" htmlFor={`${uid}-start`}>
          Starts
          <input id={`${uid}-start`} type="time" autoFocus={!touch} required className={`${field} tabular font-sans normal-case tracking-normal`} value={form.start} onChange={set("start")} aria-invalid={error?.field === "start" || undefined} />
        </label>
        <label className="flex flex-col gap-1 font-mono text-[11px] uppercase tracking-[0.14em] text-text-faint" htmlFor={`${uid}-end`}>
          Ends
          <input id={`${uid}-end`} type="time" required className={`${field} tabular font-sans normal-case tracking-normal`} value={form.end} onChange={set("end")} aria-invalid={error?.field === "end" || undefined} />
        </label>
      </div>
      <label className="flex flex-col gap-1 font-mono text-[11px] uppercase tracking-[0.14em] text-text-faint" htmlFor={`${uid}-room`}>
        Room
        <input id={`${uid}-room`} className={`${field} font-sans normal-case tracking-normal`} value={form.room} maxLength={40} placeholder="Same room" onChange={set("room")} />
      </label>
      {!error && clash.length > 0 && (
        // a warning, not a refusal: two things at once does happen (a lab running over)
        <p role="status" className="text-xs" style={{ color: "var(--urgency-near)" }}>
          Overlaps {clash.map((o) => `${o.title} ${formatClock(o.start)}–${formatClock(o.end)}`).join(", ")}.
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-urgency-now">
          {error.text}
        </p>
      )}
      <div className="flex items-center gap-2">
        <button type="submit" className="rounded-pill bg-accent px-4 py-1.5 text-sm font-medium text-accent-fg transition-transform active:scale-[0.97]">
          Move class
        </button>
        <button type="button" onClick={onCancel} className="rounded-pill px-3 py-1.5 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text">
          Back
        </button>
      </div>
    </form>
  );
}

/** A deadline pin: what's due and a one-click Mark done. */
export function DeadlinePopover({
  pin,
  onComplete,
  children,
}: {
  pin: { id: string; title: string; at: number };
  onComplete: (id: string) => void;
  children: React.ReactNode;
}) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="bottom" align="center" sideOffset={8} collisionPadding={12} className={`${surface} w-64`}>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-text-faint">Due today</p>
          <p className="mt-1 font-display text-[1.2rem] leading-tight" style={{ fontWeight: 450 }}>
            {pin.title}
          </p>
          <p className="tabular mt-1 text-sm text-text-muted">{formatClock(pin.at)}</p>
          <Popover.Close asChild>
            <button type="button" className={`${action} mt-3 border-t border-border pt-3`} onClick={() => onComplete(pin.id)}>
              Mark done
            </button>
          </Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const KIND_WORD: Record<string, string> = { assignment: "Assignment", quiz: "Quiz", project: "Project", lab: "Lab record", other: "Deadline" };

/** A deadline row in the Ledger: its details, with Edit (the Schedule dialog) and the subject. */
export function DeadlineDetailPopover({
  row,
  onEdit,
  children,
}: {
  row: { id: string; title: string; kind?: string; notes?: string; subjectId?: string; subject?: string; at: number; late: boolean };
  onEdit: (id: string) => void;
  children: React.ReactNode;
}) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="bottom" align="start" sideOffset={6} collisionPadding={12} className={`${surface} w-80`}>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-faint">{KIND_WORD[row.kind ?? "other"] ?? "Deadline"}</p>
          <p className="mt-1 font-display text-[1.25rem] leading-tight" style={{ fontWeight: 450 }}>
            {row.title}
          </p>
          <dl className="mt-3 flex flex-col gap-1.5">
            <Detail label="Due">
              <span className="tabular" style={row.late ? { color: "var(--urgency-now)" } : undefined}>
                {format(row.at, "EEE d MMM · HH:mm")}
                {row.late ? " · overdue" : ""}
              </span>
            </Detail>
            {row.subject && <Detail label="Subject">{row.subject}</Detail>}
            {row.notes && <Detail label="Note">{row.notes}</Detail>}
          </dl>
          <div className="mt-3 flex flex-col gap-0.5 border-t border-border pt-2">
            <Popover.Close asChild>
              <button type="button" className={action} onClick={() => onEdit(row.id)}>
                Edit
              </button>
            </Popover.Close>
            {row.subjectId && (
              <Link href={subjectHref(row.subjectId)} className={action}>
                Open subject
              </Link>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
