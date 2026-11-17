"use client";

import { format, startOfWeek } from "date-fns";
import { useId, useState } from "react";
import { Segmented } from "@/components/ui/segmented";
import type { Semester } from "@/lib/db/types";
import { getRepositories } from "@/lib/repositories";
import { groupConsecutive, holidayRange, parseSemesterForm, semesterToForm, type SemesterForm } from "@/lib/schedule/forms";
import { weekTypeFor } from "@/lib/schedule/recurrence";
import { parseISODate } from "@/lib/schedule/time";
import { Field, ghostBtn, inputCls, primaryBtn } from "./form-ui";

/**
 * Semester dates, A/B week rotation and holidays. Edits to dates/rotation are saved
 * with one button (so a half-typed date never reshuffles the timetable); holidays
 * save as you add or remove them.
 */
export function SemesterPanel({ semester, now }: { semester: Semester; now: number }) {
  const uid = useId();
  const [form, setForm] = useState<SemesterForm>(() => semesterToForm(semester));
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(semesterToForm(semester));
  const set = <K extends keyof SemesterForm>(k: K, v: SemesterForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setError(null);
    setSaved(false);
  };
  const err = (f: string) => (error?.field === f ? error.message : null);

  const save = async () => {
    const r = parseSemesterForm(form);
    if (!r.ok) return setError({ message: r.error, field: r.field });
    await getRepositories().semesters.update(semester.id, r.value);
    setSaved(true);
  };

  // which week type this week is, using the *saved* semester (what the engine uses)
  const thisWeek = semester.weekRotation === "AB" ? weekTypeFor(new Date(now), semester) : null;

  return (
    <section className="flex flex-col gap-10" aria-label="Semester">
      <form
        className="flex max-w-xl flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label="Name" htmlFor={`${uid}-label`} error={err("label")}>
          <input id={`${uid}-label`} className={inputCls} value={form.label} maxLength={40} onChange={(e) => set("label", e.target.value)} aria-invalid={!!err("label")} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="First day" htmlFor={`${uid}-start`} error={err("startDate")}>
            <input id={`${uid}-start`} type="date" className={inputCls} value={form.startDate} onChange={(e) => set("startDate", e.target.value)} aria-invalid={!!err("startDate")} />
          </Field>
          <Field label="Last day" htmlFor={`${uid}-end`} error={err("endDate")}>
            <input id={`${uid}-end`} type="date" className={inputCls} value={form.endDate} onChange={(e) => set("endDate", e.target.value)} aria-invalid={!!err("endDate")} />
          </Field>
        </div>

        <div className="flex flex-col gap-3">
          <span className="font-mono text-xs uppercase tracking-widest text-text-faint">Weeks</span>
          <Segmented
            label="Week rotation"
            options={["none", "AB"] as const}
            value={form.weekRotation}
            onChange={(v) => set("weekRotation", v)}
            format={(v) => (v === "none" ? "Same every week" : "Alternating A / B")}
          />
          {form.weekRotation === "AB" && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-text-muted">The week that contains your first day is…</p>
              <Segmented label="First week type" options={["A", "B"] as const} value={form.firstWeekType} onChange={(v) => set("firstWeekType", v)} format={(v) => `Week ${v}`} />
              <p className="text-xs text-text-faint">Classes marked “A only” or “B only” on the Week tab follow this.</p>
            </div>
          )}
          {thisWeek && !dirty && (
            <p className="tabular text-sm text-text-muted">
              This week (from {format(startOfWeek(new Date(now), { weekStartsOn: 1 }), "d MMM")}) is <span className="text-text">Week {thisWeek}</span>.
            </p>
          )}
        </div>

        {error && !error.field && <p role="alert" className="text-sm text-urgency-now">{error.message}</p>}
        <div className="flex items-center gap-3">
          <button type="submit" className={primaryBtn} disabled={!dirty}>
            Save semester
          </button>
          {dirty && (
            <button type="button" className={ghostBtn} onClick={() => { setForm(semesterToForm(semester)); setError(null); }}>
              Revert
            </button>
          )}
          {saved && !dirty && <span role="status" className="text-sm text-text-muted">Saved.</span>}
        </div>
      </form>

      <Holidays semester={semester} />
    </section>
  );
}

function Holidays({ semester }: { semester: Semester }) {
  const uid = useId();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    const r = holidayRange(from, to || from);
    if (!r.ok) return setError(r.error);
    const repos = getRepositories();
    for (const d of r.value) await repos.semesters.addHoliday(semester.id, d);
    setFrom("");
    setTo("");
    setError(null);
  };

  // group consecutive days into ranges for display: "7–9 Nov"
  const ranges = groupConsecutive(semester.holidays);

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <div>
        <h2 className="font-display text-3xl">Holidays</h2>
        <p className="mt-1 text-sm text-text-muted">No classes on these days, and no reminders for them. Exams and deadlines still count.</p>
      </div>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Field label="From" htmlFor={`${uid}-from`}>
          <input id={`${uid}-from`} type="date" className={inputCls} value={from} onChange={(e) => { setFrom(e.target.value); setError(null); }} />
        </Field>
        <Field label="To (optional)" htmlFor={`${uid}-to`}>
          <input id={`${uid}-to`} type="date" className={inputCls} value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setError(null); }} />
        </Field>
        <button type="submit" className={ghostBtn} disabled={!from}>
          Add holiday
        </button>
      </form>
      {error && <p role="alert" className="text-sm text-urgency-now">{error}</p>}

      {ranges.length === 0 ? (
        <p className="text-sm text-text-faint">No holidays yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {ranges.map((r) => (
            <li key={r.from} className="inline-flex items-center gap-2 rounded-pill border border-border bg-surface-1 py-1 pl-3 pr-1 text-sm">
              <span className="tabular">{r.from === r.to ? format(parseISODate(r.from), "EEE d MMM") : `${format(parseISODate(r.from), "d MMM")} – ${format(parseISODate(r.to), "d MMM")}`}</span>
              <button
                type="button"
                aria-label={`Remove holiday ${r.from === r.to ? r.from : `${r.from} to ${r.to}`}`}
                className="grid size-6 place-items-center rounded-pill text-text-faint hover:bg-surface-3 hover:text-text"
                onClick={() => {
                  const repos = getRepositories();
                  void Promise.all(r.days.map((d) => repos.semesters.removeHoliday(semester.id, d)));
                }}
              >
                <span aria-hidden>✕</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
