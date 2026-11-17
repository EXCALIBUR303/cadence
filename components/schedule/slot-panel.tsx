"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { HHmm, SlotKind, Subject, TimetableSlot, WeekFilter } from "@/lib/db/types";
import { getRepositories } from "@/lib/repositories";
import {
  DAY_LONG,
  DAY_SHORT,
  WEEK_ORDER,
  conflictsFor,
  describeRange,
  isHHmm,
} from "@/lib/schedule/grid";
import { aliasFor, matchSubject, parseLabel, withAlias } from "@/lib/schedule/trace";
import { dangerBtn, ghostBtn, inputCls, primaryBtn } from "./form-ui";

export type PanelState =
  | { mode: "new"; day: number; start: HHmm; end: HHmm; anchor: { x: number; y: number } }
  | { mode: "edit"; slot: TimetableSlot; anchor: { x: number; y: number } };

const KINDS: Array<{ id: SlotKind; label: string }> = [
  { id: "lecture", label: "Lecture" },
  { id: "lab", label: "Lab" },
  { id: "tutorial", label: "Tutorial" },
  { id: "studio", label: "Studio" },
  { id: "other", label: "Other" },
];

const PANEL_W = 352;

/**
 * The paint popover (blueprint §E3): after sweeping a time range you type a name or
 * tap a subject, choose which days it repeats on, and it's in. The same panel edits an
 * existing class. Not modal: Esc or a click outside closes it.
 */
export function SlotPanel({
  state,
  subjects,
  slots,
  semesterId,
  rotating,
  onClose,
}: {
  state: PanelState;
  subjects: Subject[];
  slots: TimetableSlot[];
  semesterId: string;
  rotating: boolean;
  onClose: () => void;
}) {
  const uid = useId();
  const ref = useRef<HTMLDivElement>(null);
  const editing = state.mode === "edit" ? state.slot : undefined;

  const [days, setDays] = useState<number[]>(() => [state.mode === "new" ? state.day : state.slot.dayOfWeek]);
  const [start, setStart] = useState<HHmm>(state.mode === "new" ? state.start : state.slot.start);
  const [end, setEnd] = useState<HHmm>(state.mode === "new" ? state.end : state.slot.end);
  const [label, setLabel] = useState("");
  const [subjectId, setSubjectId] = useState(editing?.subjectId ?? "");
  const [kind, setKind] = useState<SlotKind>(editing?.kind ?? "lecture");
  const [kindTouched, setKindTouched] = useState(false);
  const [room, setRoom] = useState(editing?.room ?? "");
  const [faculty, setFaculty] = useState(editing?.faculty ?? "");
  const [batch, setBatch] = useState(editing?.batch ?? "");
  const [weekFilter, setWeekFilter] = useState<WeekFilter>(editing?.weekFilter ?? "all");
  const [copyDays, setCopyDays] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const match = useMemo(() => matchSubject(label, subjects), [label, subjects]);
  const guessed = useMemo(() => parseLabel(label), [label]);

  // the label's own hints (…-L → lab, "@ B204" → room) apply until the student says otherwise
  const effectiveKind = kindTouched || !guessed.kind ? kind : guessed.kind;
  const effectiveRoom = room || guessed.room || "";

  // ---- close on Esc / outside pointer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [onClose]);

  // ---- placement: beside the pointer, kept on screen; a bottom sheet on phones
  const narrow = typeof window !== "undefined" && window.innerWidth < 640;
  const pos = narrow
    ? { left: 0, right: 0, bottom: 0 }
    : (() => {
        const top = Math.max(8, Math.min(state.anchor.y - 24, window.innerHeight - 440));
        return {
          left: Math.max(8, Math.min(state.anchor.x + 14, window.innerWidth - PANEL_W - 8)),
          top,
          width: PANEL_W,
          // never taller than the room below it; the panel scrolls, its action row stays put
          maxHeight: window.innerHeight - top - 8,
        };
      })();

  const toggle = (list: number[], d: number, min = 0) => (list.includes(d) ? (list.length > min ? list.filter((x) => x !== d) : list) : [...list, d]);

  const timesError = !isHHmm(start) || !isHHmm(end) ? "Pick a start and end time." : end <= start ? "A class has to end after it starts." : null;

  const overlaps = useMemo(() => {
    if (timesError) return [];
    const draft = { dayOfWeek: 0, start, end, weekFilter };
    return days.flatMap((d) => conflictsFor({ ...draft, dayOfWeek: d }, slots, editing?.id).map((s) => ({ day: d, slot: s })));
  }, [days, start, end, weekFilter, slots, editing?.id, timesError]);
  const nameOf = (id: string) => subjects.find((s) => s.id === id)?.name ?? "another class";

  const learnAlias = async (subject: Subject) => {
    const alias = aliasFor(label);
    if (!alias) return;
    if (subject.aliases?.includes(alias)) return;
    await getRepositories().subjects.update(subject.id, { aliases: withAlias(subject, alias) });
  };

  const commitNew = async (subject: Subject) => {
    if (timesError) return setError(timesError);
    const repos = getRepositories();
    await repos.slots.createMany(
      days.map((d) => ({
        semesterId,
        subjectId: subject.id,
        dayOfWeek: d,
        start,
        end,
        kind: effectiveKind,
        room: effectiveRoom || undefined,
        faculty: faculty.trim() || undefined,
        batch: batch.trim() || undefined,
        weekFilter,
      })),
    );
    await learnAlias(subject);
    onClose();
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (timesError) return setError(timesError);
    if (!subjectId) return setError("Pick a subject.");
    const repos = getRepositories();
    const fields = {
      subjectId,
      start,
      end,
      kind,
      room: room.trim() || undefined,
      faculty: faculty.trim() || undefined,
      batch: batch.trim() || undefined,
      weekFilter,
    };
    await repos.slots.update(editing.id, { ...fields, dayOfWeek: days[0] });
    const extra = days.slice(1);
    if (extra.length) await repos.slots.createMany(extra.map((d) => ({ semesterId, dayOfWeek: d, ...fields })));
    if (copyDays.length) await repos.slots.createMany(copyDays.map((d) => ({ semesterId, dayOfWeek: d, ...fields })));
    onClose();
  };

  const title = days.length === 1 ? DAY_LONG[days[0]] : "New class";

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={editing ? "Edit class" : "Add class"}
      className="fixed z-50 flex max-h-[92dvh] flex-col gap-3 overflow-y-auto overscroll-contain rounded-t-panel border border-border-strong bg-surface-3 p-4 shadow-elev-3 sm:rounded-panel"
      style={pos}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type !== "checkbox") e.preventDefault();
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-text-faint">{editing ? "Edit class" : "Add class"}</p>
          <p className="tabular mt-0.5 text-sm">
            {title} · {timesError ? "—" : describeRange(start, end)}
          </p>
        </div>
        <button type="button" aria-label="Close" onClick={onClose} className="grid size-8 place-items-center rounded-pill text-text-faint hover:bg-surface-2 hover:text-text">
          <span aria-hidden>✕</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs text-text-faint">
          Starts
          <input type="time" step={300} className={inputCls} value={start} onChange={(e) => { setStart(e.target.value as HHmm); setError(null); }} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-text-faint">
          Ends
          <input type="time" step={300} className={inputCls} value={end} onChange={(e) => { setEnd(e.target.value as HHmm); setError(null); }} />
        </label>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-xs text-text-faint">{editing ? "Days" : "Repeats every"}</legend>
        <div className="flex flex-wrap gap-1">
          {WEEK_ORDER.map((d) => {
            const on = days.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={DAY_LONG[d]}
                onClick={() => setDays((cur) => toggle(cur, d, 1))}
                className={`tabular h-8 min-w-10 rounded-pill border px-2 text-xs transition-colors ${on ? "border-accent bg-accent-soft text-text" : "border-border text-text-muted hover:bg-surface-2"}`}
              >
                {DAY_SHORT[d]}
              </button>
            );
          })}
        </div>
      </fieldset>

      {!editing && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-label`} className="text-xs text-text-faint">
            Name or abbreviation
          </label>
          <input
            id={`${uid}-label`}
            autoFocus
            className={inputCls}
            value={label}
            placeholder="DSA, Maths-L, Thermo…"
            autoComplete="off"
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && match) void commitNew(match.subject);
            }}
          />
          {label.trim() && (
            <p className="text-xs text-text-faint" aria-live="polite">
              {match ? (
                <>
                  Looks like <span className="text-text">{match.subject.name}</span>. Press Enter, or pick another below.
                </>
              ) : (
                "Pick the subject below — Cadence will remember this name."
              )}
            </p>
          )}
        </div>
      )}

      <div>
        <p className="mb-1.5 text-xs text-text-faint">{editing ? "Subject" : "Subject (tap to add)"}</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Subject">
          {subjects.map((s) => {
            const selected = editing ? subjectId === s.id : false;
            const suggested = !editing && match?.subject.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={editing ? selected : undefined}
                onClick={() => (editing ? setSubjectId(s.id) : void commitNew(s))}
                className={`inline-flex max-w-full items-center gap-2 rounded-pill border px-3 py-1.5 text-sm transition-colors active:scale-[0.97] ${
                  selected || suggested ? "border-accent bg-accent-soft text-text" : "border-border text-text-muted hover:bg-surface-2 hover:text-text"
                }`}
              >
                <span className="size-2 shrink-0 rounded-pill" style={{ background: `var(--${s.color})` }} aria-hidden />
                <span className="truncate">{s.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs text-text-faint">
          Type
          <select
            className={inputCls}
            value={editing ? kind : effectiveKind}
            onChange={(e) => {
              setKind(e.target.value as SlotKind);
              setKindTouched(true);
            }}
          >
            {KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-text-faint">
          Room
          <input className={inputCls} value={editing ? room : effectiveRoom} maxLength={24} placeholder="B204" onChange={(e) => setRoom(e.target.value)} />
        </label>
      </div>

      <details className="group text-sm">
        <summary className="cursor-pointer select-none text-xs text-text-faint hover:text-text-muted">More: faculty, batch{rotating ? ", A/B weeks" : ""}</summary>
        <div className="mt-2 flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-text-faint">
              Faculty
              <input className={inputCls} value={faculty} maxLength={40} onChange={(e) => setFaculty(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-text-faint">
              Batch
              <input className={inputCls} value={batch} maxLength={16} placeholder="B2" onChange={(e) => setBatch(e.target.value)} />
            </label>
          </div>
          {rotating && (
            <div role="group" aria-label="Weeks" className="flex gap-1.5">
              {(["all", "A", "B"] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={weekFilter === w}
                  onClick={() => setWeekFilter(w)}
                  className={`h-8 rounded-pill border px-3 text-xs ${weekFilter === w ? "border-accent bg-accent-soft text-text" : "border-border text-text-muted hover:bg-surface-2"}`}
                >
                  {w === "all" ? "Every week" : `Week ${w} only`}
                </button>
              ))}
            </div>
          )}
        </div>
      </details>

      {editing && (
        <fieldset>
          <legend className="mb-1.5 text-xs text-text-faint">Also add on…</legend>
          <div className="flex flex-wrap gap-1.5">
            {WEEK_ORDER.filter((d) => !days.includes(d)).map((d) => {
              const on = copyDays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={`Copy to ${DAY_LONG[d]}`}
                  onClick={() => setCopyDays((c) => toggle(c, d))}
                  className={`tabular h-8 min-w-10 rounded-pill border px-2 text-xs ${on ? "border-accent bg-accent-soft text-text" : "border-border text-text-muted hover:bg-surface-2"}`}
                >
                  {DAY_SHORT[d]}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {overlaps.length > 0 && (
        <p className="text-xs" style={{ color: "var(--urgency-near)" }}>
          Overlaps {nameOf(overlaps[0].slot.subjectId)} on {DAY_SHORT[overlaps[0].day]}
          {overlaps.length > 1 ? ` (+${overlaps.length - 1})` : ""}. That’s fine for batches; they’ll sit side by side.
        </p>
      )}
      {(error || timesError) && (
        <p role="alert" className="text-xs text-urgency-now">
          {error ?? timesError}
        </p>
      )}

      {editing && (
        <div className="sticky -bottom-4 -mx-4 -mb-4 flex items-center gap-2 border-t border-border bg-surface-3 px-4 py-3">
          <button type="button" className={primaryBtn} onClick={() => void saveEdit()} disabled={!!timesError}>
            Save
          </button>
          <button type="button" className={ghostBtn} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={`${dangerBtn} ml-auto`}
            onClick={() => {
              if (!confirmDelete) return setConfirmDelete(true);
              void getRepositories().slots.remove(editing.id).then(onClose);
            }}
          >
            {confirmDelete ? "Really delete?" : "Delete"}
          </button>
        </div>
      )}
    </div>
  );
}
