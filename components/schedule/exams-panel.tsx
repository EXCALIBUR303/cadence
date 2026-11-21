"use client";

import { format } from "date-fns";
import { useId, useState } from "react";
import { PlusIcon } from "@/components/shell/icons";
import type { Exam, Subject } from "@/lib/db/types";
import { getRepositories } from "@/lib/repositories";
import {
  EXAM_KINDS,
  KIND_LABEL,
  emptyExamForm,
  examToForm,
  parseExamForm,
  type ExamForm,
} from "@/lib/schedule/forms";
import { formatExamUntil } from "@/lib/schedule/format";
import type { ScheduleData } from "@/lib/schedule/use-schedule-data";
import { syllabusSummary } from "@/lib/subjects/stats";
import { Field, FormDialog, SubjectSelect, ghostBtn, inputCls } from "./form-ui";
import { StaggerItem, StaggerList } from "@/components/motion/stagger";

export type ExamEditing = { mode: "new" } | { mode: "edit"; exam: Exam };
type Editing = ExamEditing;

/** Exams list + add/edit dialog (blueprint Step 8: exams CRUD with syllabus groups). */
export function ExamsPanel({ data, now }: { data: ScheduleData; now: number }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const subjectById = new Map(data.subjects.map((s) => [s.id, s]));
  const upcoming = data.exams.filter((e) => e.status === "upcoming").sort((a, b) => a.startsAt - b.startsAt);
  const past = data.exams.filter((e) => e.status !== "upcoming").sort((a, b) => b.startsAt - a.startsAt);

  return (
    <section className="flex flex-col gap-6" aria-label="Exams">
      <div className="flex items-center justify-between gap-4">
        <p className="max-w-xl text-sm text-text-muted">
          Exams count down on Today and the Pulse. Pick which units each one covers and your coverage ring tells the truth.
        </p>
        <button type="button" onClick={() => setEditing({ mode: "new" })} disabled={data.subjects.length === 0} className={`${ghostBtn} inline-flex shrink-0 items-center gap-2`}>
          <PlusIcon width={15} height={15} /> Add exam
        </button>
      </div>

      {data.subjects.length === 0 ? (
        <Empty line="Add a subject first, then its exams show up here." />
      ) : upcoming.length === 0 ? (
        <Empty line="No exams on the calendar. Add one and the countdown starts." />
      ) : (
        <StaggerList as="ul" className="flex flex-col gap-2">
          {upcoming.map((e, i) => (
            <ExamRow key={e.id} index={i} exam={e} subject={subjectById.get(e.subjectId)} groups={data.groupsBySubject[e.subjectId]?.length ?? 0} now={now} onEdit={() => setEditing({ mode: "edit", exam: e })} />
          ))}
        </StaggerList>
      )}

      {past.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer select-none font-mono text-xs uppercase tracking-widest text-text-faint hover:text-text-muted">
            Done & archived · {past.length}
          </summary>
          <StaggerList as="ul" className="mt-3 flex flex-col gap-2">
            {past.map((e, i) => (
              <ExamRow key={e.id} index={i} exam={e} subject={subjectById.get(e.subjectId)} groups={data.groupsBySubject[e.subjectId]?.length ?? 0} now={now} onEdit={() => setEditing({ mode: "edit", exam: e })} muted />
            ))}
          </StaggerList>
        </details>
      )}

      {editing && <ExamDialog key={editing.mode === "edit" ? editing.exam.id : "new"} editing={editing} data={data} now={now} onClose={() => setEditing(null)} />}
    </section>
  );
}

function Empty({ line }: { line: string }) {
  return <p className="rounded-card border border-dashed border-border-strong px-5 py-8 text-center text-sm text-text-muted">{line}</p>;
}

function ExamRow({
  index,
  exam,
  subject,
  groups,
  now,
  onEdit,
  muted,
}: {
  index: number;
  exam: Exam;
  subject?: Subject;
  groups: number;
  now: number;
  onEdit: () => void;
  muted?: boolean;
}) {
  const color = subject ? `var(--${subject.color})` : "var(--text-faint)";
  const upcoming = exam.status === "upcoming" && exam.startsAt > now;
  return (
    <StaggerItem as="li" index={index}>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit ${exam.title}${subject ? `, ${subject.name}` : ""}`}
        className={`flex w-full items-center gap-4 rounded-card border border-border bg-surface-1 px-4 py-3 text-left transition-colors hover:bg-surface-2 ${muted ? "opacity-70" : ""}`}
      >
        <span className="h-9 w-1 shrink-0 rounded-pill" style={{ background: color }} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {exam.title} <span className="font-normal text-text-muted">· {subject?.name ?? "Unknown subject"}</span>
          </span>
          <span className="tabular block truncate text-xs text-text-muted">
            {KIND_LABEL[exam.kind]} · {format(exam.startsAt, "EEE d MMM · HH:mm")}
            {exam.durationMin ? ` · ${exam.durationMin} min` : ""}
            {exam.venue ? ` · ${exam.venue}` : ""}
          </span>
        </span>
        <span className="hidden shrink-0 text-xs text-text-faint sm:inline">{syllabusSummary(exam.syllabusGroupIds, groups)}</span>
        {upcoming && <span className="tabular shrink-0 text-sm text-text-muted">{formatExamUntil(exam.startsAt, now)}</span>}
        {exam.status !== "upcoming" && <span className="shrink-0 text-xs text-text-faint">{exam.status}</span>}
      </button>
    </StaggerItem>
  );
}

export function ExamDialog({ editing, data, now, onClose, defaultSubjectId }: { editing: ExamEditing; data: ScheduleData; now: number; onClose: () => void; defaultSubjectId?: string }) {
  const uid = useId();
  const exam = editing.mode === "edit" ? editing.exam : undefined;
  const [form, setForm] = useState<ExamForm>(() => (exam ? examToForm(exam) : emptyExamForm(defaultSubjectId ?? data.subjects[0]?.id ?? "", now)));
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof ExamForm>(k: K, v: ExamForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setError(null);
  };
  const groups = data.groupsBySubject[form.subjectId] ?? [];
  const err = (field: string) => (error?.field === field ? error.message : null);

  const save = async () => {
    const r = parseExamForm(form);
    if (!r.ok) return setError({ message: r.error, field: r.field });
    const repos = getRepositories();
    // units that no longer belong to the chosen subject can't stay in the syllabus
    const valid = new Set(groups.map((g) => g.id));
    const value = { ...r.value, syllabusGroupIds: r.value.syllabusGroupIds.filter((id) => valid.has(id)) };
    if (exam) await repos.exams.update(exam.id, value);
    else await repos.exams.create(value);
    onClose();
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={exam ? "Edit exam" : "Add exam"}
      description="The countdown and reminders follow this."
      submitLabel={exam ? "Save changes" : "Add exam"}
      onSubmit={() => void save()}
      error={error && !error.field ? error.message : null}
      onDelete={
        exam
          ? () => {
              if (!confirmDelete) return setConfirmDelete(true);
              void getRepositories().exams.remove(exam.id).then(onClose);
            }
          : undefined
      }
      deleteLabel={confirmDelete ? "Really delete?" : "Delete"}
    >
      <Field label="Subject" htmlFor={`${uid}-subject`} error={err("subjectId")}>
        <SubjectSelect id={`${uid}-subject`} value={form.subjectId} onChange={(v) => set("subjectId", v)} subjects={data.subjects} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name" htmlFor={`${uid}-title`} error={err("title")}>
          <input id={`${uid}-title`} className={inputCls} value={form.title} maxLength={60} onChange={(e) => set("title", e.target.value)} aria-invalid={!!err("title")} />
        </Field>
        <Field label="Type" htmlFor={`${uid}-kind`}>
          <select id={`${uid}-kind`} className={inputCls} value={form.kind} onChange={(e) => set("kind", e.target.value as ExamForm["kind"])}>
            {EXAM_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" htmlFor={`${uid}-date`} error={err("date")}>
          <input id={`${uid}-date`} type="date" className={inputCls} value={form.date} onChange={(e) => set("date", e.target.value)} aria-invalid={!!err("date")} />
        </Field>
        <Field label="Starts" htmlFor={`${uid}-time`} error={err("time")}>
          <input id={`${uid}-time`} type="time" className={inputCls} value={form.time} onChange={(e) => set("time", e.target.value)} aria-invalid={!!err("time")} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Length (min)" htmlFor={`${uid}-dur`} error={err("durationMin")}>
          <input id={`${uid}-dur`} inputMode="numeric" className={inputCls} value={form.durationMin} placeholder="120" onChange={(e) => set("durationMin", e.target.value.replace(/\D/g, ""))} aria-invalid={!!err("durationMin")} />
        </Field>
        <Field label="Venue" htmlFor={`${uid}-venue`}>
          <input id={`${uid}-venue`} className={inputCls} value={form.venue} maxLength={40} placeholder="Hall B" onChange={(e) => set("venue", e.target.value)} />
        </Field>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 font-mono text-xs uppercase tracking-widest text-text-faint">Syllabus</legend>
        {groups.length === 0 ? (
          <p className="text-sm text-text-muted">The whole subject. Add units to the subject to choose which ones this exam covers.</p>
        ) : (
          <>
            <p className="text-xs text-text-faint">{form.syllabusGroupIds.length === 0 ? "Whole subject. Tick units to narrow it down." : `${form.syllabusGroupIds.length} of ${groups.length} units`}</p>
            <div className="flex flex-wrap gap-2">
              {groups.map((g) => {
                const on = form.syllabusGroupIds.includes(g.id);
                return (
                  <label key={g.id} className={`inline-flex cursor-pointer items-center gap-2 rounded-pill border px-3 py-1.5 text-sm transition-colors ${on ? "border-accent bg-accent-soft text-text" : "border-border text-text-muted hover:bg-surface-3"}`}>
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={on}
                      onChange={() => set("syllabusGroupIds", on ? form.syllabusGroupIds.filter((id) => id !== g.id) : [...form.syllabusGroupIds, g.id])}
                    />
                    {g.name}
                  </label>
                );
              })}
            </div>
          </>
        )}
      </fieldset>
      {exam && (
        <Field label="Status" htmlFor={`${uid}-status`}>
          <select
            id={`${uid}-status`}
            className={inputCls}
            defaultValue={exam.status}
            onChange={(e) => void getRepositories().exams.setStatus(exam.id, e.target.value as Exam["status"])}
          >
            <option value="upcoming">Upcoming</option>
            <option value="done">Done</option>
            <option value="archived">Archived</option>
          </select>
        </Field>
      )}
    </FormDialog>
  );
}
