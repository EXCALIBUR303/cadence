"use client";

import type { JSONContent } from "@tiptap/react";
import { format, isToday } from "date-fns";
import Link from "next/link";
import { ButtonLink } from "@/components/ds/button";
import { Card } from "@/components/ds/card";
import { Kbd } from "@/components/ds/kbd";
import { useRouter } from "next/navigation";
import { useRouteIds } from "@/lib/use-route-ids";
import { ViewTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StaggerItem, StaggerList } from "@/components/motion/stagger";
import { PlusIcon } from "@/components/shell/icons";
import { NotesEditor, type NotesHandle } from "@/components/study/notes-editor";
import type { Material, MaterialGroup, Note, Subject } from "@/lib/db/types";
import { getRepositories } from "@/lib/repositories";
import { studyHref, subjectHref, subjectNotesHref, subjectTitleName } from "@/lib/routes";
import { anchorsByMaterial, type AnchorPdf } from "@/lib/study/anchors";
import { useStudyEntry } from "@/lib/study/return";
import { useSubjectsData } from "@/lib/subjects/use-subjects-data";
import { Skeleton } from "@/components/ds/skeleton";

const SAVE_MS = 500;
const heading = "type-label";

/** The subject's PDFs in board order: unit by unit, then the loose ones, each in its own order. */
function orderedPdfs(materials: Material[], groups: MaterialGroup[]): Material[] {
  const unit = new Map(groups.map((g) => [g.id, g.order]));
  const rank = (m: Material) => (m.groupId && unit.has(m.groupId) ? unit.get(m.groupId)! : Number.MAX_SAFE_INTEGER);
  return materials.filter((m) => m.kind === "pdf").sort((a, b) => rank(a) - rank(b) || a.order - b.order);
}

/**
 * /subjects/[id]/notes (PLAN_V2 §3.4): one free document per subject, for what belongs to
 * the course rather than to one PDF. The same editor as Study Mode; "@" links a page of any
 * of the subject's PDFs, and those links open Study Mode at that page.
 */
export function SubjectNotesScreen() {
  const { subjectId = "" } = useRouteIds();
  const data = useSubjectsData();

  // the saved note is read once: the editor owns the document after that
  const [loaded, setLoaded] = useState<{ subjectId: string; note: Note | null } | null>(null);
  useEffect(() => {
    let live = true;
    void getRepositories()
      .notes.forSubject(subjectId)
      .then((note) => live && setLoaded({ subjectId, note: note ?? null }));
    return () => {
      live = false;
    };
  }, [subjectId]);

  const subject = data?.subjects.find((s) => s.id === subjectId);
  const pdfs = useMemo(
    () => (data && subject ? orderedPdfs(data.materialsBySubject[subject.id] ?? [], data.groupsBySubject[subject.id] ?? []) : []),
    [data, subject],
  );

  if (data === undefined || !loaded || loaded.subjectId !== subjectId) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-label="Opening notes">
        <Skeleton className="h-24 w-full max-w-xl" />
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Skeleton className="h-[60vh]" />
          <Skeleton className="h-48" />
        </div>
      </div>
    );
  }
  if (!subject) {
    return (
      <section className="flex flex-col gap-4 pt-6">
        <h1 className="type-display">Subject not found</h1>
        <p className="max-w-xl text-text-muted">It may have been deleted on this device.</p>
        <ButtonLink href="/subjects" className="w-fit">
          ← All subjects
        </ButtonLink>
      </section>
    );
  }
  return <Notes key={subject.id} subject={subject} pdfs={pdfs} note={loaded.note} />;
}

type SaveState = { kind: "idle"; at?: number } | { kind: "saving" } | { kind: "saved"; at: number };

function Notes({ subject, pdfs, note }: { subject: Subject; pdfs: Material[]; note: Note | null }) {
  const router = useRouter();
  const editor = useRef<NotesHandle | null>(null);
  const color = `var(--${subject.color})`;

  // ---- autosave: debounced, flushed when the page is hidden or left
  const [doc, setDoc] = useState<unknown>(note?.doc ?? null);
  const [save, setSave] = useState<SaveState>({ kind: "idle", at: note?.updatedAt });
  const pending = useRef<JSONContent | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setDoc(next);
    void getRepositories()
      .notes.save({ subjectId: subject.id, doc: next })
      .then((row) => setSave((s) => (pending.current || s.kind !== "saving" ? s : { kind: "saved", at: row.updatedAt })));
  }, [subject.id]);
  const onChange = useCallback(
    (d: JSONContent) => {
      pending.current = d;
      setSave((s) => (s.kind === "saving" ? s : { kind: "saving" }));
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_MS);
    },
    [flush],
  );
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  // ---- the editor's "@" menu and live titles read these
  const anchorPdfs = useMemo<AnchorPdf[]>(() => pdfs.map((m) => ({ id: m.id, title: m.title, pageCount: m.pageCount, lastPage: m.lastPage })), [pdfs]);
  const linked = useMemo(() => anchorsByMaterial(doc), [doc]);

  const open = useCallback(
    (materialId: string, page?: number, y?: number) => {
      const m = pdfs.find((p) => p.id === materialId);
      if (!m) return; // a link to a PDF that was deleted: the chip says so
      flush();
      useStudyEntry.getState().open({ materialId, page: page ?? (m.lastPage || 1), y, from: subjectNotesHref(subject.id) });
      router.push(studyHref(subject.id, materialId));
    },
    [flush, pdfs, router, subject.id],
  );

  return (
    <div className="flex flex-col gap-8">
      <Link href={subjectHref(subject.id)} className="hit relative w-fit text-sm text-text-muted transition-colors hover:text-text">
        ← {subject.name}
      </Link>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className={`${heading} flex items-center gap-2`}>
            <span className="size-2 rounded-pill" style={{ background: color }} aria-hidden />
            Subject notes
          </p>
          <ViewTransition name={subjectTitleName(subject.id)} share="morph" default="none">
            <h1 className="type-display mt-2" style={{ fontSize: "clamp(2.25rem, 6.2vw, 4.25rem)" }}>
              {subject.name}
            </h1>
          </ViewTransition>
          <p className="mt-2 max-w-xl text-sm text-text-muted">
            One page for the whole subject: formulas, summaries, what to ask in class. Type <Kbd>@</Kbd> to point at a page in any of its PDFs.
          </p>
        </div>
        <SaveStatus state={save} />
      </header>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card as="article" className="min-w-0 px-5 py-6 sm:px-10 sm:py-9">
          <NotesEditor
            ref={editor}
            label={`Notes for ${subject.name}`}
            initialDoc={(note?.doc as JSONContent | undefined) ?? null}
            getPage={() => 1}
            getPageCount={() => 0}
            pdfs={anchorPdfs}
            onChange={onChange}
            onAnchor={(page, y, materialId) => materialId && open(materialId, page, y)}
          />
        </Card>

        <aside aria-labelledby="notes-pdfs" className="flex flex-col gap-3 lg:sticky lg:top-24">
          <h2 id="notes-pdfs" className={heading}>
            PDFs in this subject
          </h2>
          {pdfs.length === 0 ? (
            <p className="rounded-card border border-dashed border-border px-4 py-5 text-sm text-text-muted">
              Upload PDFs on the <Link href={subjectHref(subject.id)} className="text-accent underline-offset-2 hover:underline">subject page</Link> to link their pages from here.
            </p>
          ) : (
            <StaggerList as="ul" className="flex flex-col gap-2">
              {pdfs.map((m, i) => (
                <StaggerItem as="li" key={m.id} index={i} className="card-lift surface-l2 flex flex-col gap-2 rounded-card border border-border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => open(m.id)}
                      className="min-w-0 text-left text-sm font-medium transition-colors hover:text-accent pointer-coarse:min-h-11"
                      aria-label={`Open ${m.title}${m.lastPage > 1 ? ` at page ${m.lastPage}` : ""}`}
                    >
                      <span className="line-clamp-2">{m.title}</span>
                    </button>
                    <span className="tabular shrink-0 pt-0.5 text-xs text-text-faint">{m.pageCount} p</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(linked.get(m.id) ?? []).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => open(m.id, p)}
                        aria-label={`p.${p} of ${m.title}, open in Study Mode`}
                        className="relative tabular rounded-pill pointer-coarse:min-h-11 border border-border-strong bg-accent-soft px-2 py-0.5 font-mono text-[11px] text-accent transition-colors hover:border-accent"
                      >
                        p.{p}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => editor.current?.insertAnchor(m.lastPage || 1, { materialId: m.id, title: m.title })}
                      aria-label={`Link p.${m.lastPage || 1} of ${m.title} at the cursor`}
                      className="relative ml-auto inline-flex items-center gap-1 rounded-pill pointer-coarse:min-h-11 px-2 py-0.5 text-xs text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
                    >
                      <PlusIcon width={12} height={12} />
                      Link p.{m.lastPage || 1}
                    </button>
                  </div>
                </StaggerItem>
              ))}
            </StaggerList>
          )}
        </aside>
      </div>
    </div>
  );
}

function SaveStatus({ state }: { state: SaveState }) {
  const text =
    state.kind === "saving"
      ? "Saving…"
      : state.kind === "saved"
        ? `Saved · ${format(state.at, "HH:mm")}`
        : state.at
          ? `Last edited ${isToday(state.at) ? format(state.at, "HH:mm") : format(state.at, "d MMM")}`
          : "Stored on this device";
  return (
    <p className="tabular shrink-0 text-xs text-text-faint" data-save={state.kind}>
      {text}
    </p>
  );
}
