/**
 * A calendar file (.ics, RFC 5545) read on the device (PLAN_V2 §3.7). A timetable only needs a
 * small part of the format, so this is our own reader rather than ical.js (docs/DECISIONS.md):
 *
 *   - line unfolding (CRLF or LF, continuation lines start with a space or tab) and TEXT escapes;
 *   - VEVENT with DTSTART / DTEND (or DURATION), SUMMARY, LOCATION, DESCRIPTION, UID, STATUS;
 *   - times written three ways: with a TZID (kept as the wall-clock time it says, which is what a
 *     timetable is), floating (the same), or in UTC (`…Z`, turned into the calendar's own zone,
 *     X-WR-TIMEZONE, or else the device's);
 *   - RRULE FREQ=WEEKLY with BYDAY, INTERVAL, UNTIL and COUNT; EXDATE; RECURRENCE-ID (a single
 *     date of a series moved or cancelled).
 *
 * Nested components (VALARM, VTIMEZONE) are skipped. All-day events are read but marked, since a
 * class has a time. Pure: no DOM, no clock.
 */
import type { HHmm, ISODate } from "@/lib/db/types";

export interface IcsTime {
  date: ISODate;
  time: HHmm;
}

export interface IcsRule {
  freq: string;
  /** 0 = Sunday … 6 = Saturday */
  byDay: number[];
  interval: number;
  /** the last date it can fall on (from UNTIL), in the event's own time */
  until?: ISODate;
  count?: number;
}

export interface IcsEvent {
  uid?: string;
  summary: string;
  location?: string;
  description?: string;
  start: IcsTime;
  end: IcsTime;
  allDay: boolean;
  rrule?: IcsRule;
  /** dates of the series left out (EXDATE) */
  exdates: ISODate[];
  /** set on a single changed date of a series: the date it originally fell on */
  recurrenceId?: ISODate;
  cancelled: boolean;
}

export interface IcsCalendar {
  name?: string;
  /** X-WR-TIMEZONE, used for UTC times */
  zone?: string;
  events: IcsEvent[];
}

export class IcsError extends Error {}

const DAYS: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

interface Line {
  name: string;
  params: Record<string, string>;
  value: string;
}

/** Join folded lines back into whole content lines. */
export function unfold(text: string): string[] {
  const raw = text.replace(/^﻿/, "").split(/\r\n|\n|\r/);
  const out: string[] = [];
  for (const l of raw) {
    if ((l.startsWith(" ") || l.startsWith("\t")) && out.length) out[out.length - 1] += l.slice(1);
    else if (l.length) out.push(l);
  }
  return out;
}

/** `NAME;P1=a;P2="b:c":value` → its parts. Colons inside quoted parameter values don't end the name. */
export function parseLine(line: string): Line | null {
  let i = 0;
  let quoted = false;
  for (; i < line.length; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    else if (c === ":" && !quoted) break;
  }
  if (i >= line.length) return null;
  const head = line.slice(0, i);
  const value = line.slice(i + 1);
  const parts: string[] = [];
  let cur = "";
  quoted = false;
  for (const c of head) {
    if (c === '"') quoted = !quoted;
    if (c === ";" && !quoted) {
      parts.push(cur);
      cur = "";
    } else cur += c;
  }
  parts.push(cur);
  const params: Record<string, string> = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: parts[0].toUpperCase(), params, value };
}

/** TEXT values: \n, \, \; and \\ escapes. */
export function unescapeText(v: string): string {
  return v.replace(/\\([nN,;\\])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c));
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The wall-clock date and time of a UTC instant in an IANA zone (falls back to UTC for an unknown zone). */
export function wallTimeIn(ms: number, zone: string): IcsTime {
  let f: Intl.DateTimeFormat;
  try {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  } catch {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === "24" ? "00" : p.hour}:${p.minute}` };
}

interface ReadTime extends IcsTime {
  allDay: boolean;
}

/** One DATE or DATE-TIME value: `20250106`, `20250106T090000`, `20250106T033000Z`. */
export function readTime(value: string, zone: string): ReadTime | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, hh, mm, ss, z] = m;
  if (hh === undefined) return { date: `${y}-${mo}-${d}`, time: "00:00", allDay: true };
  if (z) return { ...wallTimeIn(Date.UTC(+y, +mo - 1, +d, +hh, +mm, +(ss ?? 0)), zone), allDay: false };
  return { date: `${y}-${mo}-${d}`, time: `${hh}:${mm}`, allDay: false };
}

/** ISO 8601 durations as RFC 5545 writes them: P1D, PT1H30M, P1W. */
export function readDuration(v: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m || v.trim() === "P" || v.trim().endsWith("T")) return null;
  const [, sign, w, d, h, mi, s] = m;
  const min = (+(w ?? 0) * 7 + +(d ?? 0)) * 1440 + +(h ?? 0) * 60 + +(mi ?? 0) + Math.floor(+(s ?? 0) / 60);
  return sign === "-" ? -min : min;
}

/** Day of the week (0 = Sunday) of a calendar date, independent of any zone. */
export const weekdayOf = (date: ISODate): number => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

/** A date plus some days. */
export function addDaysISO(date: ISODate, days: number): ISODate {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** A wall-clock time plus some minutes (may roll to the next date). */
export function addMinutes(t: IcsTime, minutes: number): IcsTime {
  const [y, m, d] = t.date.split("-").map(Number);
  const [hh, mm] = t.time.split(":").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d, hh, mm + minutes));
  return { date: `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`, time: `${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}` };
}

function readRule(v: string, zone: string): IcsRule {
  const parts = Object.fromEntries(
    v.split(";").map((p) => {
      const eq = p.indexOf("=");
      return [p.slice(0, eq).toUpperCase(), p.slice(eq + 1)];
    }),
  );
  const byDay = (parts.BYDAY ?? "")
    .split(",")
    .map((s: string) => DAYS[s.trim().slice(-2).toUpperCase()])
    .filter((n: number | undefined): n is number => n !== undefined);
  const interval = Math.max(1, Number.parseInt(parts.INTERVAL ?? "1", 10) || 1);
  const until = parts.UNTIL ? readTime(parts.UNTIL, zone)?.date : undefined;
  const count = parts.COUNT ? Number.parseInt(parts.COUNT, 10) : undefined;
  return { freq: (parts.FREQ ?? "").toUpperCase(), byDay: [...new Set(byDay)].sort(), interval, until, count: count && count > 0 ? count : undefined };
}

/** The device's zone, or UTC where it can't be told. */
function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/**
 * Read a calendar file. Throws IcsError when the text isn't a calendar at all. `zone` overrides
 * the zone used for UTC times (tests; by default the calendar's X-WR-TIMEZONE, then the device's).
 */
export function parseIcs(text: string, opts: { zone?: string } = {}): IcsCalendar {
  const lines = unfold(text);
  if (!lines.some((l) => /^BEGIN:VCALENDAR\s*$/i.test(l))) throw new IcsError("That file isn’t a calendar (.ics).");
  const parsed = lines.map(parseLine).filter((l): l is Line => l !== null);
  const wr = parsed.find((l) => l.name === "X-WR-TIMEZONE")?.value.trim();
  const zone = opts.zone ?? wr ?? deviceZone();
  const name = parsed.find((l) => l.name === "X-WR-CALNAME")?.value;

  const events: IcsEvent[] = [];
  let ev: Line[] | null = null;
  let depth = 0; // components nested inside the event (VALARM)
  for (const l of parsed) {
    if (l.name === "BEGIN") {
      if (l.value.toUpperCase() === "VEVENT" && !ev) {
        ev = [];
        depth = 0;
      } else if (ev) depth++;
      continue;
    }
    if (l.name === "END") {
      if (ev && depth > 0) depth--;
      else if (ev && l.value.toUpperCase() === "VEVENT") {
        const e = readEvent(ev, zone);
        if (e) events.push(e);
        ev = null;
      }
      continue;
    }
    if (ev && depth === 0) ev.push(l);
  }
  return { name: name ? unescapeText(name) : undefined, zone: wr, events };
}

function readEvent(lines: Line[], zone: string): IcsEvent | null {
  const one = (n: string) => lines.find((l) => l.name === n);
  const dtStart = one("DTSTART");
  if (!dtStart) return null;
  const start = readTime(dtStart.value, zone);
  if (!start) return null;
  const allDay = start.allDay || dtStart.params.VALUE?.toUpperCase() === "DATE";

  let end: IcsTime | null = null;
  const dtEnd = one("DTEND");
  if (dtEnd) end = readTime(dtEnd.value, zone);
  if (!end) {
    const dur = one("DURATION");
    const minutes = dur ? readDuration(dur.value) : null;
    end = addMinutes(start, minutes ?? (allDay ? 1440 : 60));
  }

  const exdates: ISODate[] = [];
  for (const l of lines.filter((x) => x.name === "EXDATE")) {
    for (const v of l.value.split(",")) {
      const t = readTime(v, zone);
      if (t) exdates.push(t.date);
    }
  }
  const rule = one("RRULE");
  const rid = one("RECURRENCE-ID");
  const text = (n: string) => {
    const v = one(n)?.value;
    const s = v === undefined ? undefined : unescapeText(v).trim();
    return s || undefined;
  };
  return {
    uid: text("UID"),
    summary: text("SUMMARY") ?? "",
    location: text("LOCATION"),
    description: text("DESCRIPTION"),
    start: { date: start.date, time: start.time },
    end,
    allDay,
    rrule: rule ? readRule(rule.value, zone) : undefined,
    exdates: [...new Set(exdates)].sort(),
    recurrenceId: rid ? readTime(rid.value, zone)?.date : undefined,
    cancelled: one("STATUS")?.value.trim().toUpperCase() === "CANCELLED",
  };
}

/**
 * The last date a weekly series can fall on: UNTIL, or the date of its COUNT-th occurrence
 * (counted over its weekdays, every `interval` weeks). Undefined when it runs on for ever.
 */
export function lastDateOf(e: Pick<IcsEvent, "start" | "rrule">): ISODate | undefined {
  const r = e.rrule;
  if (!r) return e.start.date;
  if (r.until) return r.until;
  if (!r.count) return undefined;
  const days = r.byDay.length ? r.byDay : [weekdayOf(e.start.date)];
  // walk forward from the start: the start itself counts (RFC 5545: DTSTART is the first instance)
  const startDow = weekdayOf(e.start.date);
  const weekStart = addDaysISO(e.start.date, -startDow); // that week's Sunday
  let left = r.count;
  for (let w = 0; w < 520; w += r.interval) {
    for (const d of days) {
      const date = addDaysISO(weekStart, w * 7 + d);
      if (date < e.start.date) continue;
      left--;
      if (left === 0) return date;
    }
  }
  return undefined;
}
