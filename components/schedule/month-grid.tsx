"use client";

import * as Popover from "@radix-ui/react-popover";
import { format } from "date-fns";
import { useMemo, useRef, useState } from "react";
import { buttonClass } from "@/components/ds/button";
import { cx } from "@/lib/cx";
import { useLiveQuery } from "@/lib/repositories/react";
import { buildMonth, classLine, type MonthDay } from "@/lib/schedule/calendar";
import { formatClock } from "@/lib/schedule/format";
import { expandOccurrences } from "@/lib/schedule/recurrence";
import type { ScheduleData } from "@/lib/schedule/use-schedule-data";
import { subjectHref } from "@/lib/routes";
import Link from "next/link";

const HEADS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LONG_PRESS_MS = 450;
const MAX_DOTS = 4;

/** Real occurrences for the 42 days shown, with skipped, moved and extra classes applied. */
function useMonthOccurrences(data: ScheduleData, from: number, to: number) {
  const key = data.slots.map((s) => s.id).join(",");
  const exceptions = useLiveQuery((r) => r.slotExceptions.listForSlots(data.slots.map((s) => s.id)), [key], { cacheKey: `month-exceptions:${key}` });
  return useMemo(() => (exceptions ? expandOccurrences({ slots: data.slots, exceptions, semester: data.semester, from, to, includeCancelled: true }) : undefined), [exceptions, data.slots, data.semester, from, to]);
}

/**
 * The Month view (docs/v3 §6.6): six weeks, each day showing its classes as dots in the subjects'
 * colours, exams as diamonds and deadlines as ticks. A click opens that day in Week; Enter (or a
 * long press on touch) opens a popover that lists it. Arrow keys move between days.
 */
export function MonthGrid({ data, now, anchor, onOpenWeek }: { data: ScheduleData; now: number; anchor: number; onOpenWeek: (day: number) => void }) {
  const days0 = useMemo(() => buildMonth({ anchor, now, subjects: data.subjects, occurrences: [], exams: [], deadlines: [] }), [anchor, now, data.subjects]);
  const from = days0.weeks[0][0].at;
  const to = days0.weeks[5][6].at + 24 * 3600_000;
  const occurrences = useMonthOccurrences(data, from, to);
  const month = useMemo(
    () => buildMonth({ anchor, now, subjects: data.subjects, occurrences: occurrences ?? [], exams: data.exams, deadlines: data.deadlines, holidays: data.semester.holidays }),
    [anchor, now, data.subjects, data.exams, data.deadlines, data.semester.holidays, occurrences],
  );

  const all = month.weeks.flat();
  const initial = (all.find((d) => d.isToday && d.inMonth) ?? all.find((d) => d.inMonth))!.date;
  const [focusDate, setFocusDate] = useState<string>(initial);
  const focusIn = all.some((d) => d.date === focusDate) ? focusDate : initial;
  const cells = useRef(new Map<string, HTMLButtonElement>());
  const [open, setOpen] = useState<MonthDay | null>(null);
  const anchorRef = useRef<{ getBoundingClientRect: () => DOMRect }>({ getBoundingClientRect: () => new DOMRect() });
  const lastOpened = useRef<string | null>(null);
  const longPress = useRef<{ timer: ReturnType<typeof setTimeout>; fired: boolean } | null>(null);

  const showPopover = (d: MonthDay, el: HTMLElement) => {
    anchorRef.current = { getBoundingClientRect: () => el.getBoundingClientRect() };
    lastOpened.current = d.date;
    setOpen(d);
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key as "ArrowLeft"];
    const to = e.key === "Home" ? i - (i % 7) : e.key === "End" ? i - (i % 7) + 6 : step !== undefined ? i + step : undefined;
    if (to === undefined || to < 0 || to > 41) return;
    e.preventDefault();
    const next = all[to];
    setFocusDate(next.date);
    cells.current.get(next.date)?.focus();
  };

  if (occurrences === undefined) return <div aria-busy="true" className="h-[480px] w-full animate-pulse rounded-card bg-surface-1" />;

  return (
    <section aria-label="Month calendar" data-month className="flex flex-col gap-3">
      <div role="grid" aria-label={format(month.first, "MMMM yyyy")} className="overflow-hidden rounded-card border border-border surface-l2">
        <div role="row" className="grid grid-cols-7 border-b border-border">
          {HEADS.map((h) => (
            <div key={h} role="columnheader" className="px-1 py-2 text-center text-xs text-text-muted">
              {h}
            </div>
          ))}
        </div>
        {month.weeks.map((week, w) => (
          <div key={w} role="row" className="grid grid-cols-7">
            {week.map((d, c) => {
              const i = w * 7 + c;
              const dots = d.classes.slice(0, MAX_DOTS);
              const more = d.classes.length - dots.length;
              return (
                <div key={d.date} role="gridcell" className={cx("border-l border-t border-border first:border-l-0", w === 0 && "border-t-0")}>
                  <button
                    type="button"
                    ref={(el) => {
                      if (el) cells.current.set(d.date, el);
                      else cells.current.delete(d.date);
                    }}
                    data-date={d.date}
                    data-today={d.isToday ? "" : undefined}
                    data-in-month={d.inMonth ? "" : undefined}
                    aria-label={d.label}
                    aria-current={d.isToday ? "date" : undefined}
                    tabIndex={d.date === focusIn ? 0 : -1}
                    onFocus={() => setFocusDate(d.date)}
                    onKeyDown={(e) => onKey(e, i)}
                    onPointerDown={(e) => {
                      if (e.pointerType === "mouse") return;
                      const el = e.currentTarget;
                      longPress.current = { fired: false, timer: setTimeout(() => {
                        if (longPress.current) longPress.current.fired = true;
                        showPopover(d, el);
                      }, LONG_PRESS_MS) };
                    }}
                    onPointerUp={() => longPress.current && clearTimeout(longPress.current.timer)}
                    onPointerCancel={() => longPress.current && clearTimeout(longPress.current.timer)}
                    onPointerLeave={() => longPress.current && clearTimeout(longPress.current.timer)}
                    onContextMenu={(e) => longPress.current?.fired && e.preventDefault()}
                    onClick={(e) => {
                      if (longPress.current?.fired) {
                        longPress.current = null;
                        return;
                      }
                      // a click opens the day in Week; Enter and Space (a click with no pointer) list it
                      if (e.detail === 0) showPopover(d, e.currentTarget);
                      else onOpenWeek(d.at);
                    }}
                    className={cx(
                      "flex min-h-[4.25rem] w-full flex-col items-start gap-1.5 p-1.5 text-left outline-offset-[-2px] transition-colors hover:bg-surface-2 sm:min-h-[5.5rem] sm:p-2",
                      !d.inMonth && "text-text-faint",
                      d.isHoliday && "bg-[image:var(--hatch)]",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cx("tabular grid size-6 place-items-center rounded-pill text-xs", d.isToday ? "bg-accent text-accent-fg" : d.inMonth ? "text-text" : "text-text-faint")}
                    >
                      {d.n}
                    </span>
                    <span aria-hidden className="flex flex-wrap items-center gap-x-[3px] gap-y-1">
                      {dots.map((c) => (
                        <span key={c.id} data-dot="class" className="size-[7px] rounded-pill" style={{ background: c.color }} />
                      ))}
                      {more > 0 && <span className="tabular text-[10px] leading-none text-text-muted">+{more}</span>}
                      {d.exams.map((e) => (
                        <span key={e.id} data-dot="exam" className="size-[8px] rotate-45 border" style={{ borderColor: "var(--urgency-now)", background: "var(--urgency-now)" }} />
                      ))}
                      {d.deadlines.map((x) => (
                        <span key={x.id} data-dot="deadline" className="h-[9px] w-[3px] rounded-[1px]" style={{ background: "var(--text)" }} />
                      ))}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-text-muted" aria-label="Key">
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-[7px] rounded-pill bg-accent" />Class (subject colour)</li>
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-[8px] rotate-45" style={{ background: "var(--urgency-now)" }} />Exam</li>
        <li className="flex items-center gap-1.5"><span aria-hidden className="h-[9px] w-[3px] rounded-[1px] bg-text" />Deadline</li>
      </ul>

      <Popover.Root open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <Popover.Anchor virtualRef={anchorRef} />
        <Popover.Portal>
          <Popover.Content
            side="bottom"
            align="center"
            sideOffset={6}
            collisionPadding={12}
            aria-label={open ? format(open.at, "EEEE d MMMM") : "Day"}
            data-day-popover
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              if (lastOpened.current) cells.current.get(lastOpened.current)?.focus();
            }}
            className="surface-pop surface-l4 z-50 w-[min(22rem,calc(100vw-1.5rem))] rounded-card border border-border-strong p-4 outline-none"
          >
            {open && <DayDetail d={open} onOpenWeek={() => { const at = open.at; setOpen(null); onOpenWeek(at); }} />}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </section>
  );
}

function DayDetail({ d, onOpenWeek }: { d: MonthDay; onOpenWeek: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-display text-xl">{format(d.at, "EEEE d MMMM")}</h3>
      {d.empty && <p className="text-sm text-text-muted">{d.isHoliday ? "A holiday: no regular classes." : "Nothing scheduled."}</p>}
      {d.classes.length > 0 && (
        <section aria-label="Classes">
          <h4 className="type-label pb-1">Classes</h4>
          <ul className="flex flex-col gap-1.5 text-sm">
            {d.classes.map((c) => (
              <li key={c.id} className="flex items-start gap-2.5">
                <span aria-hidden className="mt-[0.45rem] size-2 shrink-0 rounded-pill" style={{ background: c.color }} />
                <span className="min-w-0">
                  <Link href={subjectHref(c.subjectId)} className="font-medium underline-offset-4 hover:underline">{c.subject}</Link>
                  <span className="block text-text-muted">
                    {classLine(c)}
                    {c.room ? ` · ${c.room}` : ""}
                    {c.moved ? " · moved" : ""}
                    {c.extra ? " · extra" : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {d.exams.length > 0 && (
        <section aria-label="Exams">
          <h4 className="type-label pb-1">Exams</h4>
          <ul className="flex flex-col gap-1.5 text-sm">
            {d.exams.map((e) => (
              <li key={e.id}>
                <span className="font-medium">{e.title}</span>
                <span className="block text-text-muted">{e.subject ? `${e.subject} · ` : ""}{formatClock(e.at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {d.deadlines.length > 0 && (
        <section aria-label="Deadlines">
          <h4 className="type-label pb-1">Deadlines</h4>
          <ul className="flex flex-col gap-1.5 text-sm">
            {d.deadlines.map((x) => (
              <li key={x.id}>
                <span className="font-medium">{x.title}</span>
                <span className="block text-text-muted">{x.subject ? `${x.subject} · ` : ""}Due {formatClock(x.at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button type="button" className={buttonClass({ variant: "quiet", size: "sm", className: "w-fit" })} onClick={onOpenWeek}>
        Open in Week
      </button>
    </div>
  );
}
