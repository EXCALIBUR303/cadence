"use client";

import { format } from "date-fns";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ViewTransition, useMemo } from "react";
import { useReminderFeed } from "@/components/pulse/reminder-provider";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { NotesIcon } from "@/components/shell/icons";
import { GlyphRing } from "@/components/today/subject-deck";
import { getRepositories } from "@/lib/repositories";
import { subjectChipName, subjectNotesHref, subjectTitleName, subjectTransitionName } from "@/lib/routes";
import { formatExamUntil } from "@/lib/schedule/format";
import { materialStats } from "@/lib/subjects/stats";
import { useSubjectsData } from "@/lib/subjects/use-subjects-data";
import { EditableText } from "./editable-text";
import { MaterialsBoard } from "./materials-board";
import { SubjectSide } from "./subject-side";

export { subjectTransitionName };

export function SubjectScreen() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const router = useRouter();
  const data = useSubjectsData();
  const feed = useReminderFeed();
  const { now } = feed;

  const subject = data?.subjects.find((s) => s.id === subjectId);
  const groups = useMemo(() => (data && subject ? (data.groupsBySubject[subject.id] ?? []) : []), [data, subject]);
  const materials = useMemo(() => (data && subject ? (data.materialsBySubject[subject.id] ?? []) : []), [data, subject]);

  const exams = useMemo(
    () => (feed.data?.exams ?? []).filter((e) => e.subjectId === subjectId && e.status === "upcoming" && e.startsAt > now).sort((a, b) => a.startsAt - b.startsAt),
    [feed.data, subjectId, now],
  );
  const deadlines = useMemo(
    () => (feed.data?.deadlines ?? []).filter((d) => d.subjectId === subjectId && !d.done).sort((a, b) => a.dueAt - b.dueAt),
    [feed.data, subjectId],
  );
  const nextClass = useMemo(
    () => feed.occurrences.filter((o) => o.subjectId === subjectId && o.status !== "cancelled" && o.start > now).sort((a, b) => a.start - b.start)[0],
    [feed.occurrences, subjectId, now],
  );

  if (data === undefined) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading subject">
        <div className="skeleton h-36 w-full" />
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="skeleton h-72" />
          <div className="skeleton h-72" />
        </div>
      </div>
    );
  }

  if (!subject) {
    return (
      <section className="flex flex-col gap-4 pt-6">
        <h1 className="font-display text-5xl">Subject not found</h1>
        <p className="max-w-xl text-text-muted">It may have been deleted, or it belongs to a semester that isn&apos;t set up on this device.</p>
        <Link href="/subjects" className="w-fit rounded-pill border border-border-strong px-4 py-2 text-sm text-text-muted hover:bg-surface-2 hover:text-text">
          ← All subjects
        </Link>
      </section>
    );
  }

  const color = `var(--${subject.color})`;
  const stats = materialStats(materials);
  const exam = exams[0];

  return (
    <div className="flex flex-col gap-8">
      <Link href="/subjects" className="w-fit text-sm text-text-muted transition-colors hover:text-text">
        ← Subjects
      </Link>

      <ViewTransition name={subjectTransitionName(subject.id)} share="morph" default="none">
        <header
          className="relative flex flex-col items-start gap-4 overflow-hidden border border-border bg-surface-1 p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6"
          style={{ borderRadius: 12 }}
        >
          <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />
          <span className="pointer-events-none absolute -left-12 -top-12 size-40 rounded-full opacity-20 blur-3xl" style={{ background: color }} />
          <ViewTransition name={subjectChipName(subject.id)} share="morph" default="none">
            <GlyphRing glyph={subject.glyph} color={color} coverage={stats.coverage} size={64} />
          </ViewTransition>
          <div className="relative min-w-0 max-w-full flex-1">
            <h1 className="font-display text-4xl leading-tight sm:text-5xl">
              <EditableText
                value={subject.name}
                label="Subject name"
                onSave={(name) => void getRepositories().subjects.update(subject.id, { name })}
                maxLength={60}
                clamp
                transitionName={subjectTitleName(subject.id)}
              />
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-text-muted">
              <span className="tabular">
                {stats.total === 0 ? "No materials yet" : `${stats.revised} of ${stats.total} revised`}
              </span>
              {exam && (
                <span style={{ color: exam.startsAt - now <= 7 * 86_400_000 ? "var(--urgency-near)" : undefined }}>
                  {exam.title} in {formatExamUntil(exam.startsAt, now)} · {format(exam.startsAt, "EEE d MMM")}
                </span>
              )}
              {nextClass && <span>Next class {format(nextClass.start, "EEE HH:mm")}</span>}
            </p>
          </div>
          <Link
            href={subjectNotesHref(subject.id)}
            className="relative inline-flex shrink-0 items-center gap-2 rounded-pill border border-border-strong px-4 py-2 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            <NotesIcon width={16} height={16} />
            Subject notes
          </Link>
        </header>
      </ViewTransition>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <MaterialsBoard subject={subject} groups={groups} materials={materials} />
        <SubjectSide subjectId={subject.id} exams={exams} deadlines={deadlines} groups={groups} now={now} />
      </div>

      <section className="flex flex-col gap-3 border-t border-border pt-6" aria-labelledby="danger">
        <h2 id="danger" className="font-mono text-xs uppercase tracking-widest text-text-faint">
          Danger zone
        </h2>
        <p className="max-w-xl text-sm text-text-muted">
          Deleting a subject removes its PDFs, notes, exams, deadlines and timetable slots from this device. This can&apos;t be undone.
        </p>
        <div>
          <HoldToConfirm
            label="Hold to delete this subject"
            onConfirm={async () => {
              await getRepositories().subjects.remove(subject.id);
              router.replace("/subjects");
            }}
          />
        </div>
      </section>
    </div>
  );
}
