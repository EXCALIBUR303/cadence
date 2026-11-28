"use client";

import { format } from "date-fns";
import { useId, useState } from "react";
import { PlusIcon } from "@/components/shell/icons";
import type { Deadline } from "@/lib/db/types";
import { getRepositories } from "@/lib/repositories";
import { DEADLINE_KINDS, KIND_LABEL, deadlineToForm, emptyDeadlineForm, parseDeadlineForm, type DeadlineForm } from "@/lib/schedule/forms";
import type { ScheduleData } from "@/lib/schedule/use-schedule-data";
import { deadlineLabel } from "@/lib/today/model";
import { Field, FormDialog, SubjectSelect, ghostBtn, inputCls } from "./form-ui";
import { StaggerItem, StaggerList } from "@/components/motion/stagger";

export type DeadlineEditing = { mode: "new" } | { mode: "edit"; deadline: Deadline };
type Editing = DeadlineEditing;

/** Deadlines list + add/edit dialog. Tick to complete; the row stays until you remove it. */
export function DeadlinesPanel({ data, now }: { data: ScheduleData; now: number }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const subjectById = new Map(data.subjects.map((s) => [s.id, s]));
  const pending = data.deadlines.filter((d) => !d.done).sort((a, b) => a.dueAt - b.dueAt);
  const done = data.deadlines.filter((d) => d.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));

  const row = (d: Deadline, i: number) => {
    const subject = d.subjectId ? subjectById.get(d.subjectId) : undefined;
    const overdue = !d.done && d.dueAt < now;
    return (
      <StaggerItem as="li" index={i} key={d.id} className="flex items-center gap-3 surface-l2 rounded-card border border-border px-4 py-3">
        <input
          type="checkbox"
          checked={d.done}
          onChange={(e) => void getRepositories().deadlines.setDone(d.id, e.target.checked)}
          aria-label={`${d.done ? "Mark not done" : "Mark done"}: ${d.title}`}
          className="hit relative size-5 shrink-0 accent-[var(--accent)]"
        />
        <button type="button" onClick={() => setEditing({ mode: "edit", deadline: d })} aria-label={`Edit ${d.title}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-chip text-left pointer-coarse:min-h-11">
          <span className="size-2 shrink-0 rounded-pill" style={{ background: subject ? `var(--${subject.color})` : "var(--text-faint)" }} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className={`block truncate text-sm ${d.done ? "text-text-faint line-through" : "font-medium"}`}>{d.title}</span>
            <span className="tabular block text-xs text-text-muted sm:truncate">
              {KIND_LABEL[d.kind]}
              {subject ? ` · ${subject.name}` : ""}
              {d.notes ? ` · ${d.notes}` : ""}
            </span>
          </span>
          <span className="tabular shrink-0 text-right text-xs" style={{ color: overdue ? "var(--urgency-now)" : "var(--text-muted)" }}>
            {d.done ? format(d.dueAt, "d MMM") : deadlineLabel(d.dueAt, now)}
          </span>
        </button>
      </StaggerItem>
    );
  };

  return (
    <section className="flex flex-col gap-6" aria-label="Deadlines">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <p className="max-w-xl text-sm text-text-muted">Assignments, lab records, submissions. They land on Today’s timeline and nudge you a day and two hours before.</p>
        <button type="button" onClick={() => setEditing({ mode: "new" })} className={`${ghostBtn} inline-flex shrink-0 items-center gap-2`}>
          <PlusIcon width={15} height={15} /> Add deadline
        </button>
      </div>

      {pending.length === 0 ? (
        <p className="rounded-card border border-dashed border-border-strong px-5 py-8 text-center text-sm text-text-muted">Nothing due. Add a deadline when one shows up.</p>
      ) : (
        <StaggerList as="ul" className="flex flex-col gap-2">{pending.map(row)}</StaggerList>
      )}

      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer select-none font-mono text-xs uppercase tracking-widest text-text-faint hover:text-text-muted">Completed · {done.length}</summary>
          <StaggerList as="ul" className="mt-3 flex flex-col gap-2">{done.map(row)}</StaggerList>
        </details>
      )}

      {editing && <DeadlineDialog key={editing.mode === "edit" ? editing.deadline.id : "new"} editing={editing} data={data} now={now} onClose={() => setEditing(null)} />}
    </section>
  );
}

export function DeadlineDialog({ editing, data, now, onClose, defaultSubjectId }: { editing: DeadlineEditing; data: ScheduleData; now: number; onClose: () => void; defaultSubjectId?: string }) {
  const uid = useId();
  const deadline = editing.mode === "edit" ? editing.deadline : undefined;
  const [form, setForm] = useState<DeadlineForm>(() => (deadline ? deadlineToForm(deadline) : emptyDeadlineForm(defaultSubjectId ?? "", now)));
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof DeadlineForm>(k: K, v: DeadlineForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setError(null);
  };
  const err = (field: string) => (error?.field === field ? error.message : null);

  const save = async () => {
    const r = parseDeadlineForm(form);
    if (!r.ok) return setError({ message: r.error, field: r.field });
    const repos = getRepositories();
    if (deadline) await repos.deadlines.update(deadline.id, r.value);
    else await repos.deadlines.create(r.value);
    onClose();
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={deadline ? "Edit deadline" : "Add deadline"}
      submitLabel={deadline ? "Save changes" : "Add deadline"}
      onSubmit={() => void save()}
      onDelete={
        deadline
          ? () => {
              if (!confirmDelete) return setConfirmDelete(true);
              void getRepositories().deadlines.remove(deadline.id).then(onClose);
            }
          : undefined
      }
      deleteLabel={confirmDelete ? "Really delete?" : "Delete"}
    >
      <Field label="What’s due" htmlFor={`${uid}-title`} error={err("title")}>
        <input id={`${uid}-title`} autoFocus className={inputCls} value={form.title} maxLength={80} placeholder="Lab record 4" onChange={(e) => set("title", e.target.value)} aria-invalid={!!err("title")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Subject" htmlFor={`${uid}-subject`}>
          <SubjectSelect id={`${uid}-subject`} value={form.subjectId} onChange={(v) => set("subjectId", v)} subjects={data.subjects} allowNone />
        </Field>
        <Field label="Type" htmlFor={`${uid}-kind`}>
          <select id={`${uid}-kind`} className={inputCls} value={form.kind} onChange={(e) => set("kind", e.target.value as DeadlineForm["kind"])}>
            {DEADLINE_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Due date" htmlFor={`${uid}-date`} error={err("date")}>
          <input id={`${uid}-date`} type="date" className={inputCls} value={form.date} onChange={(e) => set("date", e.target.value)} aria-invalid={!!err("date")} />
        </Field>
        <Field label="Due time" htmlFor={`${uid}-time`} error={err("time")}>
          <input id={`${uid}-time`} type="time" className={inputCls} value={form.time} onChange={(e) => set("time", e.target.value)} aria-invalid={!!err("time")} />
        </Field>
      </div>
      <Field label="Note" htmlFor={`${uid}-notes`} hint="Optional: portal, format, who to submit to.">
        <input id={`${uid}-notes`} className={inputCls} value={form.notes} maxLength={120} onChange={(e) => set("notes", e.target.value)} />
      </Field>
    </FormDialog>
  );
}
