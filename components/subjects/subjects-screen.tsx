"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { differenceInCalendarDays, format } from "date-fns";
import Link from "next/link";
import { ViewTransition, useMemo, useState } from "react";
import { useReminderFeed } from "@/components/pulse/reminder-provider";
import { Button, ButtonLink } from "@/components/ds/button";
import { Card } from "@/components/ds/card";
import { EmptyState } from "@/components/ds/empty-state";
import { Skeleton } from "@/components/ds/skeleton";
import { PlusIcon } from "@/components/shell/icons";
import { GlyphRing } from "@/components/today/subject-deck";
import type { Subject } from "@/lib/db/types";
import { arrayMove } from "@/lib/materials/board";
import { getRepositories } from "@/lib/repositories";
import { subjectChipName, subjectHref, subjectTitleName, subjectTransitionName } from "@/lib/routes";
import { subjectColorAt } from "@/lib/seeds/catalog";
import { materialStats } from "@/lib/subjects/stats";
import { useSubjectsData } from "@/lib/subjects/use-subjects-data";
import { StaggerItem, StaggerList } from "@/components/motion/stagger";

interface CardInfo {
  subject: Subject;
  total: number;
  revised: number;
  coverage: number | null;
  examLine?: string;
  nextClass?: string;
}

function SubjectCard({ info, dragHandle }: { info: CardInfo; dragHandle: React.ReactNode }) {
  const { subject: s } = info;
  const color = `var(--${s.color})`;
  return (
    <ViewTransition name={subjectTransitionName(s.id)} share="morph" default="none">
      <Card interactive className="group flex h-full min-h-36 flex-col overflow-hidden">
        <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />
        <span className="pointer-events-none absolute -left-10 -top-10 size-32 rounded-full opacity-20 blur-2xl" style={{ background: color }} />
        <Link href={subjectHref(s.id)} className="relative flex flex-1 flex-col justify-between gap-6 p-5 outline-offset-[-2px]">
          <div className="flex items-start justify-between gap-3">
            <ViewTransition name={subjectTitleName(s.id)} share="morph-text" default="none">
              <span className="text-base font-medium leading-snug">{s.name}</span>
            </ViewTransition>
            <ViewTransition name={subjectChipName(s.id)} share="morph" default="none">
              <GlyphRing glyph={s.glyph} color={color} coverage={info.coverage} />
            </ViewTransition>
          </div>
          <div className="flex flex-col gap-1 text-xs text-text-muted">
            <span className="tabular">
              {info.total === 0 ? "No materials yet" : `${info.total} ${info.total === 1 ? "PDF" : "PDFs"} · ${info.revised} revised`}
            </span>
            {info.examLine && <span style={{ color: "var(--urgency-near)" }}>{info.examLine}</span>}
            {info.nextClass && <span>{info.nextClass}</span>}
          </div>
        </Link>
        {dragHandle}
      </Card>
    </ViewTransition>
  );
}

function SortableSubjectCard({ info, index }: { info: CardInfo; index: number }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: info.subject.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}>
      {/* the stagger animates this wrapper; dnd-kit owns the li's transform */}
      <StaggerItem index={index} className="h-full">
        <SubjectCard
          info={info}
          dragHandle={
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              {...listeners}
              aria-label={`Move ${info.subject.name}. Press space to pick up, arrow keys to move, space to drop`}
              className="absolute bottom-3 right-3 grid size-7 pointer-coarse:size-11 cursor-grab place-items-center rounded-pill text-text-faint opacity-0 transition-opacity hover:bg-surface-3 hover:text-text focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
            >
              <span aria-hidden>⠿</span>
            </button>
          }
        />
      </StaggerItem>
    </li>
  );
}

export function SubjectsScreen() {
  const data = useSubjectsData();
  const feed = useReminderFeed();
  const { now } = feed;
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [orderDraft, setOrderDraft] = useState<{ ids: string[]; base: Subject[] } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const infos = useMemo<CardInfo[]>(() => {
    if (!data) return [];
    const upcoming = (feed.data?.exams ?? []).filter((e) => e.status === "upcoming" && e.startsAt > now).sort((a, b) => a.startsAt - b.startsAt);
    return data.subjects.map((subject) => {
      const stats = materialStats(data.materialsBySubject[subject.id] ?? []);
      const exam = upcoming.find((e) => e.subjectId === subject.id);
      const next = feed.occurrences.filter((o) => o.subjectId === subject.id && o.status !== "cancelled" && o.start > now).sort((a, b) => a.start - b.start)[0];
      const days = exam ? differenceInCalendarDays(exam.startsAt, now) : 0; // calendar days, same as Today
      return {
        subject,
        total: stats.total,
        revised: stats.revised,
        coverage: stats.coverage,
        examLine: exam ? `${exam.title} ${days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}` : undefined,
        nextClass: next ? `Next class ${format(next.start, "EEE HH:mm")}` : undefined,
      };
    });
  }, [data, feed.data, feed.occurrences, now]);

  // optimistic order while a drop is being saved; drops itself once fresh data arrives
  const ordered = useMemo(() => {
    if (!orderDraft || !data || orderDraft.base !== data.subjects) return infos;
    const byId = new Map(infos.map((i) => [i.subject.id, i]));
    return orderDraft.ids.map((id) => byId.get(id)).filter((i): i is CardInfo => !!i);
  }, [infos, orderDraft, data]);

  if (data === undefined) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading subjects">
        <Skeleton className="h-14 w-1/2 max-w-sm" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      </div>
    );
  }

  if (data === null) {
    return (
      <section className="flex flex-col gap-4 pt-6">
        <h1 className="type-display">Subjects</h1>
        <p className="max-w-xl text-text-muted">Set up your semester first and your subjects will appear here.</p>
        <ButtonLink href="/onboarding" variant="primary" className="w-fit">
          Set up my semester
        </ButtonLink>
      </section>
    );
  }

  const add = async () => {
    const clean = name.trim();
    if (!clean) return;
    setName("");
    setAdding(false);
    await getRepositories().subjects.create({ semesterId: data.semesterId, name: clean, color: subjectColorAt(data.subjects.length), glyph: "book" });
  };

  const onDragEnd = async (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = ordered.map((i) => i.subject.id);
    const from = ids.indexOf(String(e.active.id));
    const to = ids.indexOf(String(e.over.id));
    if (from < 0 || to < 0) return;
    const next = arrayMove(ids, from, to);
    setOrderDraft({ ids: next, base: data.subjects });
    await getRepositories().subjects.reorder(next);
  };

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="type-display">Subjects</h1>
          <p className="mt-1 text-text-muted">
            {data.subjects.length} {data.subjects.length === 1 ? "subject" : "subjects"} this semester
          </p>
        </div>
        {adding ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
            className="flex items-center gap-2"
          >
            <label htmlFor="new-subject" className="sr-only">
              Subject name
            </label>
            <input
              id="new-subject"
              autoFocus
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
              placeholder="Subject name"
              className="surface-l0 w-56 rounded-card border border-accent px-4 py-2.5 text-sm outline-none focus-visible:outline-none"
            />
            <Button type="submit" variant="primary" disabled={!name.trim()}>
              Add
            </Button>
          </form>
        ) : (
          <Button onClick={() => setAdding(true)} icon={<PlusIcon width={15} height={15} />}>
            Add subject
          </Button>
        )}
      </header>

      {ordered.length === 0 ? (
        <EmptyState title="No subjects yet" className="py-16">
          Add your first subject, then drop its PDFs inside.
        </EmptyState>
      ) : (
        <DndContext id="subjects-grid" sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => void onDragEnd(e)}>
          <SortableContext items={ordered.map((i) => i.subject.id)} strategy={rectSortingStrategy}>
            <StaggerList as="ul" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ordered.map((info, i) => (
                <SortableSubjectCard key={info.subject.id} info={info} index={i} />
              ))}
            </StaggerList>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}
