import { addDays, differenceInCalendarWeeks, startOfDay } from "date-fns";
import type {
  EpochMs,
  ID,
  ISODate,
  Semester,
  SlotException,
  SlotKind,
  TimetableSlot,
  WeekType,
} from "@/lib/db/types";
import { atTime, toISODate } from "./time";

export type OccurrenceStatus = "scheduled" | "moved" | "extra" | "cancelled";

/** One concrete class on one date. Computed, never stored (blueprint §E2). */
export interface Occurrence {
  /** `${slotId}@${date}` (extras: `${slotId}@${date}+${exceptionId}`) */
  id: string;
  slotId: ID;
  subjectId: ID;
  kind: SlotKind;
  date: ISODate;
  start: EpochMs;
  end: EpochMs;
  room?: string;
  faculty?: string;
  batch?: string;
  status: OccurrenceStatus;
  exceptionId?: ID;
}

/**
 * Which week type a date falls in. Weeks run Monday–Sunday; the week that
 * contains `semester.startDate` is `firstWeekType`, then they alternate.
 */
export function weekTypeFor(
  date: Date,
  semester: Pick<Semester, "startDate" | "firstWeekType">,
): WeekType {
  const [y, m, d] = semester.startDate.split("-").map(Number);
  const weeks = differenceInCalendarWeeks(date, new Date(y, m - 1, d), { weekStartsOn: 1 });
  const even = ((weeks % 2) + 2) % 2 === 0;
  const first = semester.firstWeekType;
  return even ? first : first === "A" ? "B" : "A";
}

export interface ExpandInput {
  slots: TimetableSlot[];
  exceptions: SlotException[];
  semester: Pick<Semester, "startDate" | "endDate" | "weekRotation" | "firstWeekType" | "holidays">;
  /** Range is half-open [from, to): an occurrence is included if it overlaps it. */
  from: Date | EpochMs;
  to: Date | EpochMs;
  /** Include cancelled classes (status "cancelled") — useful for the schedule editor. */
  includeCancelled?: boolean;
}

/**
 * Expand weekly slots into concrete occurrences for a time range, applying
 * semester bounds, holidays, A/B week rotation and per-date exceptions:
 *  - cancelled: the occurrence is dropped (or marked, with `includeCancelled`)
 *  - moved:     new time/room for that date only
 *  - extra:     an additional one-off class using the slot's subject/kind
 * Holidays suppress regular classes but never explicit "extra" ones.
 */
export function expandOccurrences(input: ExpandInput): Occurrence[] {
  const from = +input.from;
  const to = +input.to;
  const { slots, exceptions, semester } = input;
  if (to <= from) return [];

  const slotById = new Map(slots.map((s) => [s.id, s]));
  const changes = new Map<string, SlotException>();
  const extras = new Map<ISODate, SlotException[]>();
  for (const ex of exceptions) {
    if (ex.type === "extra") {
      const list = extras.get(ex.date) ?? [];
      list.push(ex);
      extras.set(ex.date, list);
    } else {
      changes.set(`${ex.slotId}|${ex.date}`, ex);
    }
  }
  const holidays = new Set(semester.holidays);
  const rotating = semester.weekRotation === "AB";

  const out: Occurrence[] = [];
  const push = (o: Occurrence) => {
    if (o.status === "cancelled" && !input.includeCancelled) return;
    if (o.start < to && o.end > from) out.push(o);
  };

  // An overnight-free model: scan every calendar day the range touches.
  const lastDay = startOfDay(new Date(to - 1));
  for (let day = startOfDay(new Date(from)); day <= lastDay; day = addDays(day, 1)) {
    const date = toISODate(day);
    const inSemester = date >= semester.startDate && date <= semester.endDate;

    if (inSemester && !holidays.has(date)) {
      const wt = rotating ? weekTypeFor(day, semester) : undefined;
      for (const slot of slots) {
        if (slot.dayOfWeek !== day.getDay()) continue;
        if (rotating && slot.weekFilter !== "all" && slot.weekFilter !== wt) continue;

        const ex = changes.get(`${slot.id}|${date}`);
        const base: Occurrence = {
          id: `${slot.id}@${date}`,
          slotId: slot.id,
          subjectId: slot.subjectId,
          kind: slot.kind,
          date,
          start: atTime(date, slot.start),
          end: atTime(date, slot.end),
          room: slot.room,
          faculty: slot.faculty,
          batch: slot.batch,
          status: "scheduled",
        };
        if (ex?.type === "cancelled") {
          // a class moved and then skipped stays at its moved time (Undo brings the move back)
          push({ ...base, start: atTime(date, ex.newStart ?? slot.start), end: atTime(date, ex.newEnd ?? slot.end), room: ex.room ?? slot.room, status: "cancelled", exceptionId: ex.id });
        } else if (ex?.type === "moved") {
          push({
            ...base,
            start: atTime(date, ex.newStart ?? slot.start),
            end: atTime(date, ex.newEnd ?? slot.end),
            room: ex.room ?? slot.room,
            status: "moved",
            exceptionId: ex.id,
          });
        } else {
          push(base);
        }
      }
    }

    for (const ex of extras.get(date) ?? []) {
      const slot = slotById.get(ex.slotId);
      if (!slot) continue;
      push({
        id: `${slot.id}@${date}+${ex.id}`,
        slotId: slot.id,
        subjectId: slot.subjectId,
        kind: slot.kind,
        date,
        start: atTime(date, ex.newStart ?? slot.start),
        end: atTime(date, ex.newEnd ?? slot.end),
        room: ex.room ?? slot.room,
        faculty: slot.faculty,
        batch: slot.batch,
        status: "extra",
        exceptionId: ex.id,
      });
    }
  }

  return out.sort((a, b) => a.start - b.start || a.slotId.localeCompare(b.slotId));
}
