"use client";

import * as Popover from "@radix-ui/react-popover";
import { format } from "date-fns";
import Link from "next/link";
import { formatClock } from "@/lib/schedule/format";
import { subjectHref } from "@/lib/routes";
import type { StripClass } from "@/lib/today/model";

const KIND_LABEL: Record<string, string> = { lecture: "Lecture", lab: "Lab", tutorial: "Tutorial", studio: "Studio", other: "Class" };

const surface = "popover-content z-50 w-[19rem] max-w-[calc(100vw-1.5rem)] rounded-card border border-border-strong bg-surface-3 p-4 shadow-elev-3 outline-none";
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

/**
 * A class from the Ribbon or the Day Dial: what it is, where, and three things you can do:
 * open the subject, skip today (undoable, right here), or edit the timetable. The trigger is
 * whatever you pass as `children` (a block, an arc): this only owns the popover.
 */
export function ClassPopover({
  cls,
  open,
  onOpenChange,
  onSkip,
  onRestore,
  children,
}: {
  cls: StripClass;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSkip: (slotId: string, date: string) => void;
  onRestore: (exceptionId: string) => void;
  children: React.ReactNode;
}) {
  const skipped = cls.status === "cancelled";
  const canSkip = !!cls.slotId && !!cls.date;
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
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
            {skipped ? (
              <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm" role="status">
                <span className="text-text-muted">Skipped. Pulse won&rsquo;t remind you.</span>
                {cls.exceptionId && (
                  <button
                    type="button"
                    onClick={() => onRestore(cls.exceptionId!)}
                    className="shrink-0 rounded-pill px-3 py-1 text-xs text-accent transition-colors hover:bg-accent-soft focus-visible:bg-accent-soft"
                  >
                    Undo
                  </button>
                )}
              </div>
            ) : (
              canSkip && (
                <button type="button" className={action} onClick={() => onSkip(cls.slotId!, cls.date!)}>
                  Skipping today
                </button>
              )
            )}
            <Link href={subjectHref(cls.subjectId)} className={action}>
              Open subject
            </Link>
            <Link href="/schedule" className={action}>
              Edit in Schedule
            </Link>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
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
