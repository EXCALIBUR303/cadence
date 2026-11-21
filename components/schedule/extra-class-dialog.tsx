"use client";

import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { getRepositories } from "@/lib/repositories";
import { parseExtraClass, slotForExtra } from "@/lib/schedule/changes";
import { toISODate } from "@/lib/schedule/time";
import type { ScheduleData } from "@/lib/schedule/use-schedule-data";
import { Field, FormDialog, SubjectSelect, inputCls } from "./form-ui";

/**
 * "Extra class…" (quick add, ⌘K, the Changes list): a one-off class on one date. It borrows the
 * subject's kind and faculty from one of its weekly slots, so only subjects that already have a
 * class in the week can be picked.
 */
export function ExtraClassDialog({
  data,
  now,
  onClose,
  defaultSubjectId,
}: {
  data: ScheduleData;
  now: number;
  onClose: () => void;
  defaultSubjectId?: string;
}) {
  const uid = useId();
  const router = useRouter();
  const withClasses = data.subjects.filter((s) => data.slots.some((sl) => sl.subjectId === s.id));
  const today = toISODate(new Date(now));
  // inside the semester: today, or its first day if it hasn't started yet
  const firstDate = today < data.semester.startDate ? data.semester.startDate : today;
  const initialSubject = withClasses.find((s) => s.id === defaultSubjectId)?.id ?? withClasses[0]?.id ?? "";
  const suggested = initialSubject ? slotForExtra(data.slots, initialSubject, firstDate) : undefined;
  const [form, setForm] = useState({
    subjectId: initialSubject,
    date: firstDate,
    start: suggested?.start ?? "09:00",
    end: suggested?.end ?? "10:00",
    room: "",
  });
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  // until the student types a time, the times follow the subject's own class (that weekday's first)
  const [timesTouched, setTimesTouched] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => {
    setError(null);
    if (k === "start" || k === "end") setTimesTouched(true);
    setForm((f) => {
      const next = { ...f, [k]: v };
      if (!timesTouched && (k === "subjectId" || k === "date") && next.subjectId && /^\d{4}-\d{2}-\d{2}$/.test(next.date)) {
        const s = slotForExtra(data.slots, next.subjectId, next.date);
        if (s) Object.assign(next, { start: s.start, end: s.end });
      }
      return next;
    });
  };

  if (withClasses.length === 0) {
    return (
      <FormDialog
        open
        onOpenChange={(o) => !o && onClose()}
        title="Extra class"
        submitLabel="Open Schedule"
        onSubmit={() => {
          onClose();
          router.push("/schedule");
        }}
      >
        <p className="text-sm text-text-muted">An extra class belongs to a subject in your week. Paint your usual classes in Schedule first.</p>
      </FormDialog>
    );
  }

  const save = async () => {
    const r = parseExtraClass(form, data.slots, data.semester);
    if (!r.ok) return setError({ text: r.error, field: r.field });
    const { slotId, date, start, end, room } = r.value;
    await getRepositories().slotExceptions.addExtra(slotId, date, start, end, room);
    onClose();
  };

  const err = (f: string) => (error?.field === f ? error.text : null);
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Extra class"
      description="A one-off class. Pulse reminds you like any other, and your usual week stays as it is."
      submitLabel="Add extra class"
      onSubmit={() => void save()}
      error={error && !error.field ? error.text : null}
    >
      <Field label="Subject" htmlFor={`${uid}-subject`} error={err("subject")}>
        <SubjectSelect id={`${uid}-subject`} value={form.subjectId} onChange={set("subjectId")} subjects={withClasses} />
      </Field>
      <Field label="Date" htmlFor={`${uid}-date`} error={err("date")} hint={form.date ? format(new Date(`${form.date}T12:00`), "EEEE d MMMM") : undefined}>
        <input
          id={`${uid}-date`}
          type="date"
          required
          className={inputCls}
          value={form.date}
          min={data.semester.startDate}
          max={data.semester.endDate}
          aria-invalid={error?.field === "date" || undefined}
          onChange={(e) => set("date")(e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Starts" htmlFor={`${uid}-start`} error={err("start")}>
          <input id={`${uid}-start`} type="time" required className={`${inputCls} tabular`} value={form.start} aria-invalid={error?.field === "start" || undefined} onChange={(e) => set("start")(e.target.value)} />
        </Field>
        <Field label="Ends" htmlFor={`${uid}-end`} error={err("end")}>
          <input id={`${uid}-end`} type="time" required className={`${inputCls} tabular`} value={form.end} aria-invalid={error?.field === "end" || undefined} onChange={(e) => set("end")(e.target.value)} />
        </Field>
      </div>
      <Field label="Room (optional)" htmlFor={`${uid}-room`}>
        <input id={`${uid}-room`} className={inputCls} value={form.room} maxLength={40} placeholder="Usual room" onChange={(e) => set("room")(e.target.value)} />
      </Field>
    </FormDialog>
  );
}
