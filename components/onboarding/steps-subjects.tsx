"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { SubjectGlyph } from "@/components/glyphs";
import { CheckIcon, PlusIcon } from "@/components/shell/icons";
import { subjectLayoutId } from "@/components/today/subject-deck";
import { addCustomSubject, newExam, type TimetableIntent } from "@/lib/onboarding/draft";
import { useOnboarding } from "@/lib/onboarding/store";
import { getField } from "@/lib/seeds/catalog";
import { toISODate } from "@/lib/schedule/time";
import { StepFrame } from "./frame";

/* ---------------------------------------------------------- step 6: subjects */

export function SubjectsStep() {
  const draft = useOnboarding((s) => s.draft);
  const update = useOnboarding((s) => s.update);
  const [newName, setNewName] = useState("");
  const kept = draft.subjects.filter((s) => s.checked).length;
  const f = draft.field ? getField(draft.field) : null;
  const disc = f && draft.discipline ? f.disciplines.find((d) => d.id === draft.discipline)?.label : null;

  const add = () => {
    update((d) => addCustomSubject(d, newName));
    setNewName("");
  };

  return (
    <StepFrame
      title="Your subjects"
      subtitle={`We picked the usual ones for ${disc ?? f?.label ?? "your programme"}, year ${draft.year}. Untick, rename or add — keep at least one.`}
      wide
    >
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {draft.subjects.map((s, i) => (
          <li
            key={s.id}
            className={`flex items-center gap-3 rounded-card border bg-surface-1 py-2 pl-2 pr-3 transition-opacity ${
              s.checked ? "border-border" : "border-transparent opacity-50"
            }`}
          >
            <button
              type="button"
              role="checkbox"
              aria-checked={s.checked}
              aria-label={`Keep ${s.name || `subject ${i + 1}`}`}
              onClick={() =>
                update((d) => ({ ...d, subjects: d.subjects.map((x) => (x.id === s.id ? { ...x, checked: !x.checked } : x)) }))
              }
              className={`grid size-8 shrink-0 place-items-center rounded-chip border transition-colors ${
                s.checked ? "border-transparent bg-accent text-accent-fg" : "border-border-strong text-transparent"
              }`}
            >
              <CheckIcon width={15} height={15} />
            </button>
            <span className="shrink-0" style={{ color: `var(--${s.color})` }}>
              <SubjectGlyph id={s.glyph} />
            </span>
            <label htmlFor={`ob-sub-${s.id}`} className="sr-only">
              Subject {i + 1} name
            </label>
            <input
              id={`ob-sub-${s.id}`}
              value={s.name}
              maxLength={60}
              onChange={(e) =>
                update((d) => ({ ...d, subjects: d.subjects.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)) }))
              }
              className="min-w-0 flex-1 bg-transparent py-1.5 text-sm outline-none focus-visible:outline-none"
            />
            <span className="size-2 shrink-0 rounded-pill" style={{ background: `var(--${s.color})` }} aria-hidden />
          </li>
        ))}
      </ul>

      <div className="flex max-w-md items-center gap-2">
        <label htmlFor="ob-add" className="sr-only">
          Add a subject
        </label>
        <input
          id="ob-add"
          value={newName}
          maxLength={60}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault(); // Enter here adds, it doesn't continue
              add();
            }
          }}
          placeholder="Add a subject"
          className="flex-1 rounded-card border border-dashed border-border-strong bg-transparent px-4 py-2.5 text-sm outline-none placeholder:text-text-faint focus:border-accent focus-visible:outline-none"
        />
        <button
          type="button"
          onClick={add}
          disabled={!newName.trim()}
          aria-label="Add subject"
          className="grid size-10 place-items-center rounded-card border border-border-strong text-text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
        >
          <PlusIcon />
        </button>
      </div>
      <p className="text-sm text-text-faint" aria-live="polite">
        {kept} {kept === 1 ? "subject" : "subjects"} selected
      </p>
    </StepFrame>
  );
}

/* --------------------------------------------------------- step 7: timetable */

const INTENTS: { id: TimetableIntent; title: string; line: string }[] = [
  { id: "now", title: "Build it now", line: "About two minutes. Opens right after this, from Today." },
  { id: "photo", title: "Use a photo", line: "Trace your timetable over a photo of it." },
  { id: "later", title: "Later", line: "Today will keep a gentle reminder until you do." },
];

export function TimetableStep() {
  const draft = useOnboarding((s) => s.draft);
  const update = useOnboarding((s) => s.update);
  const kept = draft.subjects.filter((s) => s.checked && s.name.trim());
  const today = toISODate(new Date());
  const hasExam = (id: string) => draft.exams.some((e) => e.subjectId === id);

  return (
    <StepFrame title="Your timetable and exams" subtitle="Both optional. You can do either later from Schedule." wide>
      <div role="radiogroup" aria-label="Timetable" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {INTENTS.map((o) => {
          const on = draft.timetable === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => update({ timetable: o.id })}
              className={`flex flex-col gap-1 rounded-panel border p-5 text-left transition-colors ${
                on ? "border-accent bg-accent-soft" : "border-border bg-surface-1 hover:bg-surface-2"
              }`}
            >
              <span className="font-medium">{o.title}</span>
              <span className="text-sm text-text-muted">{o.line}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg">Any exams coming up?</h2>
          <p className="text-sm text-text-muted">Tap a subject to add its exam date.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {kept.map((s) => (
            <motion.button
              key={s.id}
              type="button"
              layoutId={subjectLayoutId(s.id)}
              aria-pressed={hasExam(s.id)}
              onClick={() =>
                update((d) =>
                  hasExam(s.id) ? d : { ...d, exams: [...d.exams, { ...newExam(d), subjectId: s.id }] },
                )
              }
              className="flex items-center gap-2 border border-border-strong bg-surface-1 px-3.5 py-2 text-sm text-text-muted transition-colors hover:text-text aria-pressed:border-accent aria-pressed:text-text"
              style={{ borderRadius: 999 }}
            >
              <span className="size-2 rounded-pill" style={{ background: `var(--${s.color})` }} />
              {s.name}
            </motion.button>
          ))}
        </div>

        {draft.exams.length > 0 && (
          <ul className="flex flex-col gap-2">
            {draft.exams.map((e) => {
              const subject = draft.subjects.find((s) => s.id === e.subjectId);
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface-1 px-4 py-3">
                  <span className="flex min-w-40 flex-1 items-center gap-2 text-sm">
                    <span className="size-2 rounded-pill" style={{ background: subject ? `var(--${subject.color})` : undefined }} />
                    {subject?.name ?? "Subject"}
                  </span>
                  <label className="sr-only" htmlFor={`ob-exam-date-${e.id}`}>
                    Exam date for {subject?.name}
                  </label>
                  <input
                    id={`ob-exam-date-${e.id}`}
                    type="date"
                    min={today}
                    value={e.date}
                    onChange={(ev) =>
                      update((d) => ({ ...d, exams: d.exams.map((x) => (x.id === e.id ? { ...x, date: ev.target.value } : x)) }))
                    }
                    className="tabular rounded-chip border border-border bg-bg px-3 py-1.5 text-sm [color-scheme:inherit]"
                  />
                  <label className="sr-only" htmlFor={`ob-exam-time-${e.id}`}>
                    Exam time for {subject?.name}
                  </label>
                  <input
                    id={`ob-exam-time-${e.id}`}
                    type="time"
                    value={e.time}
                    onChange={(ev) =>
                      update((d) => ({ ...d, exams: d.exams.map((x) => (x.id === e.id ? { ...x, time: ev.target.value } : x)) }))
                    }
                    className="tabular rounded-chip border border-border bg-bg px-3 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => update((d) => ({ ...d, exams: d.exams.filter((x) => x.id !== e.id) }))}
                    className="rounded-pill px-3 py-1.5 text-xs text-text-faint hover:bg-surface-2 hover:text-text"
                    aria-label={`Remove exam for ${subject?.name}`}
                  >
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </StepFrame>
  );
}
