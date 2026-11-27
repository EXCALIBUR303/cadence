"use client";

import { addDays, format, isSameDay } from "date-fns";
import { animate } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PlusIcon } from "@/components/shell/icons";
import { Segmented } from "@/components/ui/segmented";
import type { Subject, TimetableSlot } from "@/lib/db/types";
import { getRepositories } from "@/lib/repositories";
import {
  DAY_LONG,
  DAY_SHORT,
  gridRange,
  layoutDay,
  minutesToY,
  moveSlotTimes,
  paintRange,
  resizeSlotEnd,
  toMinutes,
  visibleDays,
} from "@/lib/schedule/grid";
import { isCurrentWeek } from "@/lib/schedule/calendar";
import { PhotoError, prepareTracePhoto } from "@/lib/schedule/photo";
import { weekTypeFor } from "@/lib/schedule/recurrence";
import { fitTrace, parseTrace, traceKey, zoomTrace, type TraceTransform } from "@/lib/schedule/trace";
import type { ScheduleData } from "@/lib/schedule/use-schedule-data";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { ghostBtn } from "./form-ui";
import { IcsImport } from "./ics-import";
import { PhotoReader } from "./photo-reader";
import { flyName } from "./review-table";
import { SlotPanel, type PanelState } from "./slot-panel";
import { TraceLayer } from "./trace-layer";
import { useTracePhoto } from "./use-trace-photo";

const PX_PER_HOUR = 56;
const GUTTER = 52;

/** The "ghost week" shown on an empty timetable: where classes usually go, as dashed outlines. */
const GHOST: Record<number, Array<[string, string]>> = {
  1: [["09:00", "10:00"], ["11:00", "12:00"]],
  2: [["10:00", "11:00"]],
  3: [["09:00", "10:00"], ["14:00", "15:00"]],
  4: [["11:00", "12:00"]],
  5: [["09:00", "10:00"]],
};

type Drag = {
  id: string;
  mode: "move" | "resize";
  day: number;
  start: string;
  end: string;
  /** the slot's saved position when the drag began: the override lapses once the database moves on */
  from: { day: number; start: string; end: string };
};

/**
 * Week grid editor with Trace mode (blueprint §E3). Sweep a range on a day to add a
 * class; click one to edit; drag to move, drag the bottom edge to resize. With a
 * timetable photo behind it, you trace the photo.
 */
export function WeekEditor({ data, now, weekStart, selected }: { data: ScheduleData; now: number; weekStart: number; selected?: number }) {
  const { semester, subjects, slots } = data;
  const rotating = semester.weekRotation === "AB";

  const [showSunday, setShowSunday] = useState(false);
  const [view, setView] = useState<"all" | "A" | "B">("all");
  const [paint, setPaint] = useState<{ day: number; y0: number; y1: number } | null>(null);
  const [panel, setPanel] = useState<PanelState | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [aligning, setAligning] = useState(false);
  const [traceOn, setTraceOn] = useState(true);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [gridWidth, setGridWidth] = useState(0);
  const [importing, setImporting] = useState(false);
  const [flying, setFlying] = useState<ReadonlySet<string>>(() => new Set());
  const [importNote, setImportNote] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [planeEl, setPlaneEl] = useState<HTMLDivElement | null>(null);
  const readBtn = useRef<HTMLButtonElement>(null);
  const allowed = useMotionAllowed();
  /** "Read the photo" can't: the language file is missing. One shake, 3 × 4 px (PLAN_V2_MOTION §4). */
  const shakeRead = () => {
    if (allowed && readBtn.current) animate(readBtn.current, { x: [0, -4, 4, -4, 4, -4, 4, 0] }, { duration: 0.42, ease: "easeInOut" });
  };

  const colsRef = useRef<HTMLDivElement>(null);
  const paintRef = useRef<{ day: number; y0: number; rect: DOMRect } | null>(null);
  const dragRef = useRef<{ id: string; mode: "move" | "resize"; x: number; y: number; moved: boolean; slot: TimetableSlot } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const days = visibleDays(slots, showSunday);
  const range = useMemo(() => gridRange(slots), [slots]);
  const hours = Math.round((range.endMin - range.startMin) / 60);
  const height = hours * PX_PER_HOUR;
  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const todayDow = new Date(now).getDay();
  // the week the stepper shows: each column is a real date, and the now line belongs to this week only
  const colDate = (dow: number) => addDays(weekStart, (dow + 6) % 7);
  const currentWeek = isCurrentWeek(weekStart, now);
  const weekType = rotating ? weekTypeFor(new Date(weekStart), semester) : undefined;
  const selectedRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // arriving from the Month grid: bring that day's column into view (a narrow screen scrolls sideways)
    selectedRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [selected, weekStart]);

  useEffect(() => {
    const el = colsRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setGridWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ---- photo
  const photo = useTracePhoto(semester.id);
  const [traceState, setTraceState] = useState<TraceTransform | null>(null);
  const trace = useMemo<TraceTransform | null>(() => {
    if (!photo) return null;
    if (traceState) return traceState;
    try {
      return parseTrace(localStorage.getItem(traceKey(semester.id)), photo.aspect);
    } catch {
      return fitTrace(photo.aspect);
    }
  }, [photo, traceState, semester.id]);
  const setTrace = (t: TraceTransform) => {
    setTraceState(t);
    try {
      localStorage.setItem(traceKey(semester.id), JSON.stringify(t));
    } catch {
      /* not remembered */
    }
  };

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    try {
      const { blob, aspect } = await prepareTracePhoto(file);
      await getRepositories().semesters.setTracePhoto(semester.id, blob);
      setTrace(fitTrace(aspect, gridWidth > 0 ? height / gridWidth : Infinity));
      setTraceOn(true);
      setAligning(true);
    } catch (e) {
      setPhotoError(e instanceof PhotoError ? e.message : "Couldn’t add that photo.");
    }
  };

  // ---- displayed slots (with the live drag applied)
  const shown = useMemo(() => {
    const matches = (s: TimetableSlot) => view === "all" || s.weekFilter === "all" || s.weekFilter === view;
    return slots.filter(matches).map((s) => {
      if (drag && drag.id === s.id && drag.from.day === s.dayOfWeek && drag.from.start === s.start && drag.from.end === s.end) {
        return { ...s, dayOfWeek: drag.day, start: drag.start, end: drag.end } as TimetableSlot;
      }
      return s;
    });
  }, [slots, view, drag]);

  // ---- painting a new class
  const onColumnDown = (e: React.PointerEvent<HTMLDivElement>, day: number) => {
    if (aligning || e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    const y = e.clientY - rect.top;
    paintRef.current = { day, y0: y, rect };
    setPanel(null);
    setDrag(null);
    setPaint({ day, y0: y, y1: y });
  };
  const onColumnMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = paintRef.current;
    if (!p) return;
    setPaint({ day: p.day, y0: p.y0, y1: e.clientY - p.rect.top });
  };
  const onColumnUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = paintRef.current;
    paintRef.current = null;
    if (!p) return;
    const y1 = e.clientY - p.rect.top;
    setPaint(null);
    const r = paintRange(p.y0, y1, range, PX_PER_HOUR);
    setPanel({ mode: "new", day: p.day, ...r, anchor: { x: e.clientX, y: e.clientY } });
  };
  const cancelPaint = () => {
    paintRef.current = null;
    setPaint(null);
  };

  // ---- moving / resizing / opening a slot
  const dayAtX = (x: number, fallback: number): number => {
    const cols = colsRef.current?.querySelectorAll<HTMLElement>("[data-day]");
    if (!cols) return fallback;
    for (const c of cols) {
      const r = c.getBoundingClientRect();
      if (x >= r.left && x < r.right) return Number(c.dataset.day);
    }
    return fallback;
  };

  const onSlotDown = (e: React.PointerEvent<HTMLDivElement>, slot: TimetableSlot) => {
    if (aligning || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const resize = (e.target as HTMLElement).dataset.resize === "true";
    dragRef.current = { id: slot.id, mode: resize ? "resize" : "move", x: e.clientX, y: e.clientY, moved: false, slot };
    setPanel(null);
  };
  const onSlotMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(e.clientX - d.x, dy) < 5) return;
    d.moved = true;
    const deltaMin = (dy / PX_PER_HOUR) * 60;
    const from = { day: d.slot.dayOfWeek, start: d.slot.start, end: d.slot.end };
    if (d.mode === "resize") {
      const t = resizeSlotEnd(d.slot.start, d.slot.end, deltaMin);
      setDrag({ id: d.id, mode: "resize", day: d.slot.dayOfWeek, ...t, from });
    } else {
      const t = moveSlotTimes(d.slot.start, d.slot.end, deltaMin);
      setDrag({ id: d.id, mode: "move", day: dayAtX(e.clientX, d.slot.dayOfWeek), ...t, from });
    }
  };
  const onSlotUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (!d.moved) {
      const r = e.currentTarget.getBoundingClientRect();
      setPanel({ mode: "edit", slot: d.slot, anchor: { x: r.right, y: r.top } });
      return;
    }
    setDrag((cur) => {
      if (cur && cur.id === d.id) {
        const unchanged = cur.day === cur.from.day && cur.start === cur.from.start && cur.end === cur.from.end;
        if (!unchanged) void getRepositories().slots.update(d.id, { dayOfWeek: cur.day, start: cur.start as TimetableSlot["start"], end: cur.end as TimetableSlot["end"] });
      }
      return cur;
    });
  };
  const onSlotKey = (e: React.KeyboardEvent<HTMLDivElement>, slot: TimetableSlot) => {
    const repos = getRepositories();
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const r = e.currentTarget.getBoundingClientRect();
      setPanel({ mode: "edit", slot, anchor: { x: r.right, y: r.top } });
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const delta = (e.key === "ArrowUp" ? -1 : 1) * (e.shiftKey ? 30 : 15);
      if (e.altKey) {
        const t = resizeSlotEnd(slot.start, slot.end, delta);
        if (t.end !== slot.end) void repos.slots.update(slot.id, { end: t.end });
      } else {
        const t = moveSlotTimes(slot.start, slot.end, delta);
        void repos.slots.update(slot.id, t);
      }
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const i = days.indexOf(slot.dayOfWeek);
      const next = days[i + (e.key === "ArrowLeft" ? -1 : 1)];
      if (next !== undefined) void repos.slots.update(slot.id, { dayOfWeek: next });
    }
  };

  const openAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const dow = days.includes(todayDow) ? todayDow : days[0];
    setPanel({ mode: "new", day: dow, start: "09:00", end: "10:00", anchor: { x: r.left, y: r.bottom + 8 } });
  };

  const paintGhost = paint
    ? (() => {
        const r = paintRange(paint.y0, paint.y1, range, PX_PER_HOUR);
        const top = minutesToY(toMinutes(r.start), range, PX_PER_HOUR);
        return { day: paint.day, top, height: minutesToY(toMinutes(r.end), range, PX_PER_HOUR) - top, label: `${r.start}–${r.end}` };
      })()
    : null;

  // a red line across today's column, only in the week that holds today and only inside the grid's hours
  const nowMin = new Date(now).getHours() * 60 + new Date(now).getMinutes();
  const nowCol = days.indexOf(todayDow);
  const nowY = minutesToY(nowMin, range, PX_PER_HOUR);
  const nowLine = currentWeek && nowCol >= 0 && nowMin >= range.startMin && nowMin <= range.endMin ? { col: nowCol, y: nowY } : null;

  const hourLabels = Array.from({ length: hours + 1 }, (_, i) => range.startMin / 60 + i);
  const cols = `repeat(${days.length}, minmax(0, 1fr))`;
  const empty = slots.length === 0;
  // the ghost week invites the first class; the photo (if any) is the invitation then
  const showGhost = empty && !(photo && traceOn) && !paint && !panel;

  return (
    <section className="flex flex-col gap-4" aria-label="Week timetable">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={openAdd} disabled={subjects.length === 0} className={`${ghostBtn} inline-flex items-center gap-2`}>
          <PlusIcon width={15} height={15} /> Add class
        </button>
        {weekType && (
          <span data-week-type={weekType} className="type-label">
            {currentWeek ? "This week" : "This view"} is week {weekType}
          </span>
        )}
        {rotating && (
          <Segmented label="Show weeks" options={["all", "A", "B"] as const} value={view} onChange={setView} format={(v) => (v === "all" ? "All weeks" : `Week ${v}`)} />
        )}
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-text-muted pointer-coarse:min-h-11">
          <input type="checkbox" checked={showSunday} onChange={(e) => setShowSunday(e.target.checked)} className="size-4 accent-[var(--accent)]" />
          Sunday
        </label>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={importing}
            aria-controls="ics-import"
            className={`${ghostBtn} ${importing ? "!border-accent !bg-accent-soft !text-text" : ""}`}
            onClick={() => {
              setImporting((v) => !v);
              setReading(false);
              setImportNote(null);
            }}
          >
            Import calendar file (.ics)
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Choose a timetable photo" onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
          {!photo ? (
            <button type="button" className={ghostBtn} onClick={() => fileRef.current?.click()}>
              Trace a timetable photo
            </button>
          ) : (
            <>
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-text-muted pointer-coarse:min-h-11">
                <input type="checkbox" checked={traceOn} onChange={(e) => { setTraceOn(e.target.checked); if (!e.target.checked) setAligning(false); }} className="size-4 accent-[var(--accent)]" />
                Photo
              </label>
              {traceOn && trace && (
                <>
                  <button
                    ref={readBtn}
                    type="button"
                    aria-expanded={reading}
                    aria-controls="photo-read"
                    className={`${ghostBtn} ${reading ? "!border-accent !bg-accent-soft !text-text" : ""}`}
                    onClick={() => {
                      setReading((v) => !v);
                      setAligning(false);
                      setImporting(false);
                      setImportNote(null);
                    }}
                  >
                    Read the photo
                  </button>
                  <button type="button" aria-pressed={aligning} onClick={() => setAligning((a) => !a)} className={`${ghostBtn} ${aligning ? "!border-accent !bg-accent-soft !text-text" : ""}`}>
                    {aligning ? "Done aligning" : "Align photo"}
                  </button>
                  {aligning && (
                    <span className="inline-flex gap-1" role="group" aria-label="Photo size">
                      <button type="button" className={`${ghostBtn} !px-3`} aria-label="Make photo smaller" onClick={() => setTrace(zoomTrace(trace, 1 / 1.06, 0, 0, gridWidth))}>
                        −
                      </button>
                      <button type="button" className={`${ghostBtn} !px-3`} aria-label="Make photo larger" onClick={() => setTrace(zoomTrace(trace, 1.06, 0, 0, gridWidth))}>
                        +
                      </button>
                    </span>
                  )}
                  <label className="inline-flex items-center gap-2 text-xs text-text-faint">
                    See-through
                    <input
                      type="range"
                      min={10}
                      max={90}
                      value={Math.round(trace.opacity * 100)}
                      onChange={(e) => setTrace({ ...trace, opacity: Number(e.target.value) / 100 })}
                      aria-label="Photo opacity"
                      className="w-24 accent-[var(--accent)]"
                    />
                  </label>
                </>
              )}
              <button type="button" className={ghostBtn} onClick={() => fileRef.current?.click()}>
                Replace
              </button>
              <button
                type="button"
                className={ghostBtn}
                onClick={() => {
                  void getRepositories().semesters.clearTracePhoto(semester.id);
                  setTraceState(null);
                  try { localStorage.removeItem(traceKey(semester.id)); } catch { /* ignore */ }
                  setAligning(false);
                }}
              >
                Remove photo
              </button>
            </>
          )}
        </div>
      </div>

      {photoError && <p role="alert" className="text-sm text-urgency-now">{photoError}</p>}
      {importing && (
        <div id="ics-import">
          <IcsImport data={data} onClose={() => setImporting(false)} onFly={(ids) => setFlying(new Set(ids))} onDone={setImportNote} />
        </div>
      )}
      {reading && photo && trace && traceOn && gridWidth > 0 && (
        <PhotoReader
          data={data}
          photoUrl={photo.url}
          aspect={photo.aspect}
          transform={trace}
          gridWidth={gridWidth}
          grid={{ width: gridWidth, height, days, rowH: PX_PER_HOUR, startMin: range.startMin }}
          planeEl={planeEl}
          onClose={() => setReading(false)}
          onFly={(ids) => setFlying(new Set(ids))}
          onDone={setImportNote}
          onLanguageMissing={shakeRead}
        />
      )}
      <p role="status" className="text-sm text-text empty:hidden">
        {importNote}
      </p>
      <p className="text-sm text-text-muted" aria-live="polite">
        {aligning
          ? "Drag the photo onto the grid, then drag each corner dot onto the same corner of your timetable: a photo taken at an angle comes out square. Corners snap to the grid's lines (hold Alt/Option to place one freely). ⌘/Ctrl + scroll zooms."
          : empty
            ? photo && traceOn
              ? "Trace your photo: drag down a day over each class, then tap its subject. Tick more days to repeat it."
              : "Drag down a day to add a class, then tap its subject. Tick more days to repeat it across the week."
            : "Drag over empty space to add a class. Select a class to edit it; drag to move; drag its bottom edge to resize."}
      </p>

      <div className="relative overflow-x-auto surface-l2 rounded-card border border-border">
        <div style={{ minWidth: 560 + days.length * 40 }}>
          <div className="grid border-b border-border" style={{ gridTemplateColumns: `${GUTTER}px ${cols}` }}>
            <span />
            {days.map((d) => {
              const date = colDate(d);
              const isToday = isSameDay(date, now);
              const isSelected = selected !== undefined && isSameDay(date, selected);
              return (
                <div
                  key={d}
                  ref={isSelected ? selectedRef : undefined}
                  data-col-date={format(date, "yyyy-MM-dd")}
                  data-selected={isSelected ? "" : undefined}
                  aria-current={isToday ? "date" : undefined}
                  className="px-2 py-2.5 text-center text-xs"
                  style={{ color: isToday ? "var(--accent)" : "var(--text-muted)", boxShadow: isSelected ? "inset 0 -2px 0 var(--accent)" : undefined }}
                >
                  <span aria-hidden>{DAY_SHORT[d]}</span>
                  <span className="sr-only">{`${DAY_LONG[d]} ${format(date, "d MMMM")}`}</span>
                  <span aria-hidden className="tabular ml-1 text-text-faint">{format(date, "d")}</span>
                  {isToday && <span role="img" className="ml-1.5 inline-block size-1.5 rounded-pill bg-accent align-middle" aria-label="today" />}
                </div>
              );
            })}
          </div>

          <div className="relative flex" style={{ height }}>
            <div className="relative shrink-0" style={{ width: GUTTER }} aria-hidden>
              {hourLabels.map((h) => (
                <span key={h} className="tabular absolute right-2 -translate-y-1/2 text-[11px] text-text-faint" style={{ top: (h - range.startMin / 60) * PX_PER_HOUR }}>
                  {String(h % 24).padStart(2, "0")}:00
                </span>
              ))}
            </div>

            <div ref={colsRef} className="relative min-w-0 flex-1">
              {photo && trace && traceOn && gridWidth > 0 && (
                <TraceLayer
                  url={photo.url}
                  aspect={photo.aspect}
                  transform={trace}
                  gridWidth={gridWidth}
                  grid={{ width: gridWidth, height, cols: days.length, rowH: PX_PER_HOUR }}
                  aligning={aligning}
                  onChange={setTrace}
                  onPlane={setPlaneEl}
                />
              )}
              <div
                className="pointer-events-none absolute inset-0"
                aria-hidden
                style={{ backgroundImage: "repeating-linear-gradient(to bottom, var(--border) 0, var(--border) 1px, transparent 1px, transparent " + PX_PER_HOUR + "px)" }}
              />
              {nowLine && (
                <div aria-hidden data-now-line className="pointer-events-none absolute inset-y-0 z-[2]" style={{ left: `${(nowLine.col / days.length) * 100}%`, width: `${100 / days.length}%` }}>
                  {/* moved once a minute, by transform only */}
                  <div className="absolute inset-x-0 top-0" style={{ transform: `translateY(${nowLine.y}px)` }}>
                    <span className="absolute -left-1 -top-[3px] size-[7px] rounded-pill" style={{ background: "var(--urgency-now)" }} />
                    <div className="h-px w-full" style={{ background: "var(--urgency-now)" }} />
                  </div>
                </div>
              )}
              <div className="relative z-[1] grid h-full" style={{ gridTemplateColumns: cols }}>
                {days.map((d) => {
                  const placed = layoutDay(shown.filter((s) => s.dayOfWeek === d));
                  return (
                    <div
                      key={d}
                      data-day={d}
                      className="relative border-l border-border"
                      style={{ touchAction: "pan-x pan-y", cursor: aligning ? "default" : "crosshair" }}
                      onPointerDown={(e) => onColumnDown(e, d)}
                      onPointerMove={onColumnMove}
                      onPointerUp={onColumnUp}
                      onPointerCancel={cancelPaint}
                    >
                      {showGhost &&
                        (GHOST[d] ?? []).map(([a, b]) => (
                          <div
                            key={a}
                            aria-hidden
                            className="pointer-events-none absolute inset-x-1.5 rounded-chip border border-dashed border-border-strong bg-surface-2/40"
                            style={{
                              top: minutesToY(toMinutes(a as TimetableSlot["start"]), range, PX_PER_HOUR) + 1,
                              height: ((toMinutes(b as TimetableSlot["end"]) - toMinutes(a as TimetableSlot["start"])) / 60) * PX_PER_HOUR - 2,
                            }}
                          />
                        ))}
                      {paintGhost && paintGhost.day === d && (
                        <div className="tabular pointer-events-none absolute inset-x-1 z-10 rounded-chip border-2 border-dashed border-accent bg-accent-soft px-2 py-1 text-xs text-text" style={{ top: paintGhost.top, height: paintGhost.height }}>
                          {paintGhost.label}
                        </div>
                      )}
                      {placed.map(({ slot, col, cols: n }) => (
                        <SlotBlock
                          key={slot.id}
                          slot={slot}
                          subject={subjectById.get(slot.subjectId)}
                          top={minutesToY(toMinutes(slot.start), range, PX_PER_HOUR)}
                          height={((toMinutes(slot.end) - toMinutes(slot.start)) / 60) * PX_PER_HOUR}
                          col={col}
                          cols={n}
                          rotating={rotating}
                          dragging={drag?.id === slot.id}
                          flying={flying.has(slot.id)}
                          selected={panel?.mode === "edit" && panel.slot.id === slot.id}
                          onDown={onSlotDown}
                          onMove={onSlotMove}
                          onUp={onSlotUp}
                          onKey={onSlotKey}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {panel && (
        <SlotPanel
          key={panel.mode === "edit" ? panel.slot.id : `new-${panel.day}-${panel.start}-${panel.end}`}
          state={panel}
          subjects={subjects}
          slots={slots}
          semesterId={semester.id}
          rotating={rotating}
          onClose={() => setPanel(null)}
        />
      )}
    </section>
  );
}

function SlotBlock({
  slot,
  subject,
  top,
  height,
  col,
  cols,
  rotating,
  dragging,
  flying,
  selected,
  onDown,
  onMove,
  onUp,
  onKey,
}: {
  slot: TimetableSlot;
  subject?: Subject;
  top: number;
  height: number;
  col: number;
  cols: number;
  rotating: boolean;
  dragging: boolean;
  flying: boolean;
  selected: boolean;
  onDown: (e: React.PointerEvent<HTMLDivElement>, s: TimetableSlot) => void;
  onMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onUp: (e: React.PointerEvent<HTMLDivElement>) => void;
  onKey: (e: React.KeyboardEvent<HTMLDivElement>, s: TimetableSlot) => void;
}) {
  const color = subject ? `var(--${subject.color})` : "var(--text-faint)";
  const name = subject?.name ?? "Unknown subject";
  const tall = height >= 44;
  // the lines drawn on the block; the accessible name starts with exactly these (WCAG 2.5.3 label in name)
  const detail = [slot.kind !== "lecture" ? slot.kind : null, rotating && slot.weekFilter !== "all" ? `${slot.weekFilter} wks` : null, slot.batch].filter(Boolean).join(" · ");
  const timeLine = `${slot.start}–${slot.end}${slot.room ? ` · ${slot.room}` : ""}`;
  const showDetail = height >= 62 && !!detail;
  const visibleLines = [name, tall ? timeLine : null, showDetail ? detail : null].filter(Boolean).join(" ");
  return (
    <div
      role="button"
      tabIndex={0}
      data-slot-id={slot.id}
      aria-label={`${visibleLines}, ${DAY_LONG[slot.dayOfWeek]} ${slot.start} to ${slot.end}. Enter to edit, arrow keys to move.`}
      onPointerDown={(e) => onDown(e, slot)}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onKeyDown={(e) => onKey(e, slot)}
      className="absolute overflow-hidden rounded-chip border text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      style={{
        top: top + 1,
        height: Math.max(14, height - 2),
        left: `calc(${(col / cols) * 100}% + 2px)`,
        width: `calc(${100 / cols}% - 4px)`,
        background: `color-mix(in oklab, ${color} 24%, var(--surface-1))`,
        borderColor: `color-mix(in oklab, ${color} 55%, transparent)`,
        borderLeft: `3px solid ${color}`,
        boxShadow: dragging ? "var(--shadow-l3)" : selected ? `0 0 0 2px ${color}` : undefined,
        zIndex: dragging ? 20 : 2,
        cursor: dragging ? "grabbing" : "grab",
        touchAction: "pan-x pan-y",
        transition: dragging ? "none" : undefined,
        ...(flying ? { viewTransitionName: flyName(slot.id), viewTransitionClass: "slot-fly" } : {}),
      }}
    >
      <div className="pointer-events-none px-1.5 py-0.5 text-xs leading-tight">
        <p className="truncate font-medium">{name}</p>
        {tall && (
          <>
            {" "}
            <p className="tabular truncate text-[11px] text-text-muted">{timeLine}</p>
          </>
        )}
        {showDetail && (
          <>
            {" "}
            <p className="truncate text-[11px] text-text-muted">{detail}</p>
          </>
        )}
      </div>
      <span data-resize="true" aria-hidden className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize" />
    </div>
  );
}
