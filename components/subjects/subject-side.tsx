"use client";

import { format } from "date-fns";
import Link from "next/link";
import { CheckIcon } from "@/components/shell/icons";
import type { Deadline, Exam, MaterialGroup } from "@/lib/db/types";
import { getRepositories } from "@/lib/repositories";
import { useLiveQuery } from "@/lib/repositories/react";
import { subjectNotesHref } from "@/lib/routes";
import { docToText } from "@/lib/search/text";
import { syllabusSummary } from "@/lib/subjects/stats";
import { deadlineLabel } from "@/lib/today/model";

const heading = "font-mono text-xs uppercase tracking-widest text-text-faint";

/** Which units count for an exam. Empty = the whole subject (the default). */
function SyllabusPicker({ exam, groups }: { exam: Exam; groups: MaterialGroup[] }) {
  const chosen = new Set(exam.syllabusGroupIds);
  const whole = chosen.size === 0;
  const set = (ids: string[]) => void getRepositories().exams.update(exam.id, { syllabusGroupIds: ids });

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface-1 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{exam.title}</p>
          <p className="tabular text-xs text-text-muted">{format(exam.startsAt, "EEE d MMM · HH:mm")}</p>
        </div>
        <span className="shrink-0 text-xs text-text-muted">{syllabusSummary(exam.syllabusGroupIds, groups.length)}</span>
      </div>

      {groups.length === 0 ? (
        <p className="text-xs text-text-faint">Add units to choose which ones this exam covers.</p>
      ) : (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="sr-only">Syllabus for {exam.title}</legend>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <input type="radio" name={`syl-${exam.id}`} checked={whole} onChange={() => set([])} className="accent-[var(--accent)]" />
            Whole subject
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <input
              type="radio"
              name={`syl-${exam.id}`}
              checked={!whole}
              onChange={() => set(groups.map((g) => g.id))}
              className="accent-[var(--accent)]"
            />
            Choose units
          </label>
          {!whole && (
            <ul className="mt-1 flex flex-col gap-1 pl-6">
              {groups.map((g) => {
                const on = chosen.has(g.id);
                const onlyOne = on && chosen.size === 1;
                return (
                  <li key={g.id}>
                    <label className={`flex items-center gap-2.5 text-sm ${onlyOne ? "opacity-60" : "cursor-pointer"}`}>
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={onlyOne} // at least one unit must stay (none selected would mean "whole subject")
                        onChange={() => set(on ? exam.syllabusGroupIds.filter((id) => id !== g.id) : [...exam.syllabusGroupIds, g.id])}
                        className="accent-[var(--accent)]"
                      />
                      <span className="truncate">{g.name}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>
      )}
    </div>
  );
}

export function SubjectSide({
  subjectId,
  exams,
  deadlines,
  groups,
  now,
}: {
  subjectId: string;
  exams: Exam[];
  deadlines: Deadline[];
  groups: MaterialGroup[];
  now: number;
}) {
  return (
    <aside className="flex flex-col gap-8">
      <section className="flex flex-col gap-3" aria-labelledby="side-exams">
        <h2 id="side-exams" className={heading}>
          Exams
        </h2>
        {exams.length === 0 ? (
          <Link
            href="/schedule"
            className="rounded-card border border-dashed border-border-strong px-4 py-5 text-center text-sm text-text-muted transition-colors hover:bg-surface-1"
          >
            No exam for this subject yet. Add one in Schedule.
          </Link>
        ) : (
          exams.map((e) => <SyllabusPicker key={e.id} exam={e} groups={groups} />)
        )}
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="side-deadlines">
        <h2 id="side-deadlines" className={`${heading} px-3`}>
          Deadlines
        </h2>
        {deadlines.length === 0 ? (
          <p className="rounded-card px-3 py-2 text-sm text-text-muted">Nothing due for this subject.</p>
        ) : (
          <ul className="flex flex-col">
            {deadlines.map((d) => (
              <li key={d.id} className="flex items-center gap-3 rounded-card px-3 py-2.5 hover:bg-surface-1">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={false}
                  aria-label={`Mark ${d.title} done`}
                  onClick={() => void getRepositories().deadlines.setDone(d.id, true)}
                  className="grid size-5 shrink-0 place-items-center rounded-chip border border-border-strong text-transparent transition-colors hover:border-accent hover:text-accent"
                >
                  <CheckIcon width={13} height={13} />
                </button>
                <span className="min-w-0 flex-1 truncate text-sm">{d.title}</span>
                <span className="tabular shrink-0 text-xs text-text-muted">{deadlineLabel(d.dueAt, now)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="side-notes">
        <h2 id="side-notes" className={`${heading} px-3`}>
          Subject notes
        </h2>
        <NotesPreview subjectId={subjectId} />
      </section>
    </aside>
  );
}

/** The first lines of the subject's own notes, as a way in (PLAN_V2 §3.4). */
function NotesPreview({ subjectId }: { subjectId: string }) {
  const note = useLiveQuery((r) => r.notes.forSubject(subjectId), [subjectId]);
  const text = note ? docToText(note.doc) : "";
  return (
    <Link
      href={subjectNotesHref(subjectId)}
      className="group flex flex-col gap-1.5 rounded-card border border-border bg-surface-1 px-4 py-4 text-sm transition-colors hover:border-border-strong"
    >
      {text ? (
        <span className="line-clamp-3 text-text-muted">{text}</span>
      ) : (
        <span className="text-text-muted">One page for the whole subject. Each PDF keeps its own notes in Study Mode.</span>
      )}
      <span className="text-accent group-hover:underline group-hover:underline-offset-2">{text ? "Open notes →" : "Start writing →"}</span>
    </Link>
  );
}
