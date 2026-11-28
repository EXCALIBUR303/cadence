"use client";

import type { JSONContent } from "@tiptap/react";
import { useRouter } from "next/navigation";
import { useRouteIds } from "@/lib/use-route-ids";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { Group, Panel, Separator, type GroupImperativeHandle, type Layout, type PanelImperativeHandle } from "react-resizable-panels";
import { useReminderFeed } from "@/components/pulse/reminder-provider";
import type { Highlight, Material, Note } from "@/lib/db/types";
import { usePrefs } from "@/lib/prefs";
import { getRepositories } from "@/lib/repositories";
import { useLiveQuery } from "@/lib/repositories/react";
import { studyHref, subjectHref } from "@/lib/routes";
import type { HighlightColor } from "@/lib/study/highlights";
import {
  DEFAULT_STUDY_PREFS,
  SPLIT_DEFAULT,
  editorHost,
  nextLayout,
  parseStudyPrefs,
  snapSplit,
  stepZoom,
  studyPrefsKey,
  type StudyLayout,
  type StudyPrefs,
} from "@/lib/study/layout";
import { useStudyEntry, useStudyReturn, type StudyEntry } from "@/lib/study/return";
import { useFocusTimer } from "@/lib/study/use-focus-timer";
import { NotesDrawer } from "./notes-drawer";
import { Button, ButtonLink } from "@/components/ds/button";
import { NotesEditor, type NotesHandle } from "./notes-editor";
import { PdfViewer, type PdfSelection, type PdfViewerHandle } from "./pdf-viewer";
import type { FindQuery, FindStatus } from "./use-pdf-find";
import { StudyNudge } from "./study-presence";
import { StudyTopBar, StudyTopBarLoading } from "./study-top-bar";


const BAR_H = 56;
const HIDE_AFTER_MS = 2000;
const SAVE_NOTES_MS = 500;
const SAVE_PAGE_MS = 800;
const SESSION_AFTER_MS = 3000;
const CHECKPOINT_MS = 30_000;
/** how long the matches take to fade once the search closes (matches .pdf-find in globals.css) */
const FIND_FADE_MS = 160;
const NO_FIND: FindStatus = { total: 0, index: 0, read: 0, pageCount: 0, done: false };

type Loaded = { blob: Blob | null; note: Note | null };

/**
 * Study Mode (blueprint §D): PDF left, notes right, Pulse reduced to a dot. Quiet by
 * design — the only motion is direct feedback (bar in/out, nudges, the divider).
 */
export function StudyScreen() {
  const { subjectId = "", materialId = "" } = useRouteIds();
  const router = useRouter();
  const feed = useReminderFeed();

  const material = useLiveQuery((r) => r.materials.get(materialId), [materialId]);
  const highlights = useLiveQuery((r) => r.highlights.listByMaterial(materialId), [materialId]) ?? EMPTY_HL;
  const subject = feed.subjects[subjectId];

  // blob + saved notes are read once: the editor owns the doc after that
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    let live = true;
    const r = getRepositories();
    void Promise.all([r.materials.getBlob(materialId), r.notes.forMaterial(materialId)]).then(([blob, note]) => {
      if (live) setLoaded({ blob: blob ?? null, note: note ?? null });
    });
    return () => {
      live = false;
    };
  }, [materialId]);

  if (material === undefined || loaded === null || !feed.ready) {
    // a visit that knows its title (a ⌘K hit) shows it at once, where the real bar will have it
    const pending = useStudyEntry.getState().entry;
    const known = pending?.materialId === materialId && pending.title ? pending.title : null;
    const s = feed.subjects[subjectId];
    return (
      <Shell>
        {known && <StudyTopBarLoading color={s ? `var(--${s.color})` : "var(--text-faint)"} subjectName={s?.name} title={known} materialId={materialId} />}
        <div className="skeleton m-6 h-[70vh]" aria-busy="true" aria-label="Opening study mode" />
      </Shell>
    );
  }
  if (!material || !subject || material.subjectId !== subjectId) {
    return (
      <Shell>
        <Missing title="Material not found" line="It may have been deleted on this device." href={subjectHref(subjectId)} />
      </Shell>
    );
  }
  if (material.kind !== "pdf" || !loaded.blob) {
    return (
      <Shell>
        <Missing title="Nothing to open" line="This material has no PDF stored on this device." href={subjectHref(subjectId)} />
      </Shell>
    );
  }
  return (
    <Study
      key={material.id}
      material={material}
      blob={loaded.blob}
      note={loaded.note}
      highlights={highlights}
      onExit={(from) => {
        useStudyReturn.getState().set(material.id);
        router.push(from ?? subjectHref(subjectId));
      }}
      onOpenOther={(otherId, p, y) => {
        useStudyEntry.getState().open({ materialId: otherId, page: p, y });
        router.push(studyHref(subjectId, otherId));
      }}
    />
  );
}

function Study({
  material,
  blob,
  note,
  highlights,
  onExit,
  onOpenOther,
}: {
  material: Material;
  blob: Blob;
  note: Note | null;
  highlights: Highlight[];
  /** `from`: where this visit came from (the subject notes page), if not the subject page */
  onExit: (from?: string) => void;
  onOpenOther: (materialId: string, page: number, y?: number) => void;
}) {
  const feed = useReminderFeed();
  const { now } = feed;
  const subject = feed.subjects[material.subjectId];
  const theme = usePrefs((s) => s.theme);
  const repos = getRepositories();

  // ---- per-material prefs (split, layout, zoom), remembered locally
  const [prefs, setPrefs] = useState<StudyPrefs>(() => {
    if (typeof window === "undefined") return DEFAULT_STUDY_PREFS;
    try {
      return parseStudyPrefs(localStorage.getItem(studyPrefsKey(material.id)));
    } catch {
      return DEFAULT_STUDY_PREFS;
    }
  });
  const savePrefs = useCallback(
    (patch: Partial<StudyPrefs>) =>
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        try {
          localStorage.setItem(studyPrefsKey(material.id), JSON.stringify(next));
        } catch {
          /* private window: fine, just not remembered */
        }
        return next;
      }),
    [material.id],
  );
  const [dim, setDim] = useState(false);

  // ---- narrow screens: one pane at a time
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const layout: StudyLayout = narrow && prefs.layout === "split" ? "pdf" : prefs.layout;

  // ---- opened at a page from elsewhere (a cross-PDF anchor, a ⌘K hit)? Read here, taken in the effect below.
  const [firstEntry] = useState(() => {
    const e = useStudyEntry.getState().entry;
    return e?.materialId === material.id ? e : null;
  });
  const startPage = firstEntry?.page ?? (material.lastPage || 1);
  const fromRef = useRef<string | undefined>(undefined);
  const viewer = useRef<PdfViewerHandle | null>(null);
  // ⌘F's search, if open. A ⌘K hit inside this PDF opens it already looking for the hit's words.
  const [find, setFind] = useState<FindQuery | null>(() => (firstEntry?.find ? { query: firstEntry.find, from: firstEntry.page, session: 1 } : null));
  const applyEntry = useCallback(
    (e: StudyEntry) => {
      // the entry this Study opened with is already in place (start page, search): nothing to redo
      if (e === firstEntry) return;
      requestAnimationFrame(() => {
        viewer.current?.scrollToPage(e.page, e.y);
        if (e.find) setFind({ query: e.find, from: e.page, session: Date.now() });
      });
    },
    [firstEntry],
  );
  useEffect(() => {
    // runs on mount and again whenever Next shows this kept-alive route: a new entry scrolls the
    // PDF there; none means this visit came from the subject page, so Back goes there
    const e = useStudyEntry.getState().take(material.id);
    fromRef.current = e?.from;
    if (e) applyEntry(e);
    // and while it's on screen: ⌘K over this same PDF hands over an entry without navigating
    return useStudyEntry.subscribe((s) => {
      if (s.entry?.materialId !== material.id) return;
      const next = useStudyEntry.getState().take(material.id);
      if (next) applyEntry(next);
    });
  }, [material.id, applyEntry]);

  // ---- page tracking, last-page memory, session log
  const [page, setPage] = useState(startPage);
  const [pageCount, setPageCount] = useState(material.pageCount);
  const pageRef = useRef(page);
  const pageCountRef = useRef(pageCount);
  const seenRef = useRef<number[]>([]);
  useEffect(() => {
    pageRef.current = page;
    pageCountRef.current = pageCount;
  });
  useEffect(() => {
    const id = setTimeout(() => void repos.materials.setLastPage(material.id, page), SAVE_PAGE_MS);
    return () => clearTimeout(id);
  }, [repos, material.id, page]);

  const timer = useFocusTimer();
  // the focus timer is shared with the rest of the app, so its block count started before this
  // visit: a session records only the blocks finished during it
  const blocksRef = useRef(0);
  const baseBlocks = useRef(timer.timer.blocks);
  useEffect(() => {
    blocksRef.current = Math.max(0, timer.timer.blocks - baseBlocks.current);
  });
  // the timer logs its blocks against what you are reading
  const { setTarget } = timer;
  useEffect(() => {
    setTarget({ subjectId: material.subjectId, materialId: material.id });
  }, [setTarget, material.subjectId, material.id]);

  useEffect(() => {
    let sessionId: string | undefined;
    let closed = false;
    const pages = () => [...seenRef.current].sort((a, b) => a - b);
    // Writes during unload can be dropped, so the session is checkpointed as it runs:
    // an abrupt close loses at most one interval.
    const checkpoint = () => {
      if (sessionId) void repos.studySessions.end(sessionId, pages(), blocksRef.current);
      void repos.materials.setLastPage(material.id, pageRef.current);
    };
    // A glance (or a dev double-mount) isn't a study session: start after a few seconds.
    const startTimer = setTimeout(() => {
      void repos.studySessions.start(material.id).then((s) => {
        if (closed) void repos.studySessions.end(s.id, pages(), blocksRef.current);
        else sessionId = s.id;
      });
    }, SESSION_AFTER_MS);
    const beat = setInterval(checkpoint, CHECKPOINT_MS);
    // opening a material starts its revision
    if (material.revisionState === "none") void repos.materials.setRevision(material.id, "in_progress");
    window.addEventListener("pagehide", checkpoint);
    return () => {
      closed = true;
      clearTimeout(startTimer);
      clearInterval(beat);
      window.removeEventListener("pagehide", checkpoint);
      checkpoint();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one session per visit
  }, [repos, material.id]);

  // ---- the one notes editor. It lives in the notes pane (split, notes only) or in the drawer
  // (PDF only), never both (PLAN_V2 §3.4). Moving it remounts it from the latest document and
  // cursor, kept here; calls made while it is being created wait for it.
  const [latest] = useState(() => new LatestNotes((note?.doc as JSONContent | undefined) ?? null));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const host = editorHost(layout, drawerOpen);
  const notes = useRef<NotesHandle | null>(null);
  const notesQueue = useRef<Array<(h: NotesHandle) => void>>([]);
  const withNotes = useCallback((fn: (h: NotesHandle) => void) => {
    const h = notes.current;
    if (h?.ready) fn(h);
    else notesQueue.current.push(fn);
  }, []);
  const onNotesReady = useCallback(() => {
    const h = notes.current;
    if (!h?.ready) return;
    for (const fn of notesQueue.current.splice(0)) fn(h);
  }, []);
  useEffect(() => {
    if (host === null) notesQueue.current = []; // nothing will mount to take them
  }, [host]);

  // ---- notes autosave (debounced; flushed on leave)
  const pendingDoc = useRef<JSONContent | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flushNotes = useCallback(() => {
    clearTimeout(saveTimer.current);
    const doc = pendingDoc.current;
    if (!doc) return;
    pendingDoc.current = null;
    void repos.notes.save({ subjectId: material.subjectId, materialId: material.id, doc });
  }, [repos, material.subjectId, material.id]);
  const onNotesChange = useCallback(
    (doc: JSONContent) => {
      latest.setDoc(doc);
      pendingDoc.current = doc;
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(flushNotes, SAVE_NOTES_MS);
    },
    [flushNotes, latest],
  );
  useEffect(() => {
    window.addEventListener("pagehide", flushNotes);
    return () => {
      window.removeEventListener("pagehide", flushNotes);
      flushNotes();
    };
  }, [flushNotes]);

  // ---- top bar auto-hide
  const [barVisible, setBarVisible] = useState(true);
  const hold = useRef(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const showBar = useCallback(() => {
    clearTimeout(hideTimer.current);
    setBarVisible(true);
  }, []);
  const onScrollActivity = useCallback(() => {
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!hold.current) setBarVisible(false);
    }, HIDE_AFTER_MS);
  }, []);
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.clientY < BAR_H + 16) showBar();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      clearTimeout(hideTimer.current);
    };
  }, [showBar]);

  // ---- panels
  const group = useRef<GroupImperativeHandle | null>(null);
  const pdfPanel = useRef<PanelImperativeHandle | null>(null);
  const notesPanel = useRef<PanelImperativeHandle | null>(null);
  const notesPane = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const g = group.current;
    if (!g) return;
    if (layout === "split") g.setLayout({ pdf: prefs.split, notes: 100 - prefs.split });
    else if (layout === "pdf") g.setLayout({ pdf: 100, notes: 0 });
    else g.setLayout({ pdf: 0, notes: 100 });
  }, [layout, prefs.split]);

  // ---- ⌘F: search this PDF. The bar lives in the top bar, the matching in the viewer.
  const [findStatus, setFindStatus] = useState<FindStatus>(NO_FIND);
  const [findFocus, setFindFocus] = useState(0);
  const findOpen = find !== null && !find.closing && layout !== "notes";
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(fadeTimer.current), []);
  const openFind = useCallback(() => {
    showBar();
    if (findOpen) return setFindFocus((n) => n + 1);
    clearTimeout(fadeTimer.current);
    setFind({ query: "", from: pageRef.current, session: Date.now() });
  }, [findOpen, showBar]);
  const closeFind = useCallback((focusPdf = true) => {
    setFind((f) => (f ? { ...f, closing: true } : f));
    clearTimeout(fadeTimer.current);
    fadeTimer.current = setTimeout(() => setFind(null), FIND_FADE_MS);
    if (focusPdf) viewer.current?.focus();
  }, []);
  const onFindQuery = useCallback((query: string) => setFind((f) => (f && !f.closing ? { ...f, query } : f)), []);
  const findStep = useCallback((dir: 1 | -1) => viewer.current?.findStep(dir), []);

  const onLayoutChanged = (l: Layout, meta: { isUserInteraction: boolean }) => {
    if (!meta.isUserInteraction || layout !== "split") return;
    const pdf = l.pdf ?? SPLIT_DEFAULT;
    if (pdf < 5) return (setFind(null), savePrefs({ layout: "notes" }));
    if (pdf > 95) return savePrefs({ layout: "pdf" });
    const snapped = snapSplit(pdf);
    if (Math.abs(snapped - pdf) > 0.05) group.current?.setLayout({ pdf: snapped, notes: 100 - snapped });
    savePrefs({ split: snapped });
  };

  const setLayout = useCallback(
    (l: StudyLayout) => {
      savePrefs({ layout: l });
      if (l === "notes") setFind(null); // no PDF to search
      // a touch screen raises its keyboard on focus and scrolls the bar away (stage 12, iOS Simulator):
      // there the student taps into the notes when they're ready to write
      if (l === "notes") {
        if (!matchMedia("(pointer: coarse)").matches) withNotes((h) => h.focus());
      } else requestAnimationFrame(() => viewer.current?.focus());
    },
    [savePrefs, withNotes],
  );

  // ---- the notes drawer (PDF only). Focus goes into the notes on open and back to the PDF on close.
  const openDrawer = useCallback(() => {
    setDrawerOpen(true);
    withNotes((h) => h.focus());
  }, [withNotes]);
  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    viewer.current?.focus();
  }, []);
  const toggleNotes = useCallback(() => {
    if (layout === "pdf") return drawerOpen ? closeDrawer() : openDrawer();
    // split: ⌘J hops between the two panes; notes only: back into the notes
    if (layout === "split" && notesPane.current?.contains(document.activeElement)) viewer.current?.focus();
    else withNotes((h) => h.focus());
  }, [closeDrawer, drawerOpen, layout, openDrawer, withNotes]);

  // ---- the thumbnail rail, remembered per PDF. On a phone it covers the PDF's edge and closes after a jump.
  const railOpen = prefs.rail && layout !== "notes";
  const toggleRail = useCallback(() => {
    if (layout === "notes") savePrefs({ layout: narrow ? "pdf" : "split", rail: true });
    else savePrefs({ rail: !prefs.rail });
  }, [layout, narrow, prefs.rail, savePrefs]);

  // ---- keyboard: ⌘\ cycles layouts, ⌘J notes, ⌘F find, ⌥⌘T pages, ⌘± zoom; any key brings the bar back
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      showBar();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === "\\") {
        e.preventDefault();
        let next = nextLayout(layout);
        if (narrow && next === "split") next = nextLayout(next);
        setLayout(next);
      } else if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        toggleNotes();
      } else if (mod && e.altKey && !e.shiftKey && e.code === "KeyT") {
        // ⌥⌘T, not the plan's ⌘⇧T: browsers keep ⌘⇧T (reopen a closed tab) and never pass it to the page
        e.preventDefault();
        toggleRail();
      } else if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
        if (layout === "notes") return; // no PDF on screen: the browser's own find, over the notes
        e.preventDefault();
        openFind();
      } else if (mod && !e.altKey && e.key.toLowerCase() === "g" && findOpen) {
        e.preventDefault();
        findStep(e.shiftKey ? -1 : 1);
      } else if (e.key === "Escape" && findOpen && !e.defaultPrevented) {
        // from the PDF (or nowhere in particular); Esc inside the notes stays the notes'
        const t = e.target instanceof Element ? e.target : null;
        if (!t || t === document.body || t.closest(".pdf-scroller")) closeFind();
      } else if (mod && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        savePrefs({ zoom: stepZoom(prefs.zoom, 1) });
      } else if (mod && e.key === "-") {
        e.preventDefault();
        savePrefs({ zoom: stepZoom(prefs.zoom, -1) });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeFind, findOpen, findStep, layout, narrow, openFind, prefs.zoom, savePrefs, setLayout, showBar, toggleNotes, toggleRail]);

  // ---- PDF ↔ notes
  const jumpTo = useCallback(
    (p: number, y?: number) => {
      if (layout === "notes") savePrefs({ layout: narrow ? "pdf" : "split" });
      // on a phone the drawer covers the page it is pointing at
      if (layout === "pdf" && narrow) setDrawerOpen(false);
      requestAnimationFrame(() => viewer.current?.scrollToPage(p, y));
    },
    [layout, narrow, savePrefs],
  );
  const onAnchor = useCallback(
    (p: number, y: number | undefined, otherId: string | undefined) => {
      if (otherId && otherId !== material.id) onOpenOther(otherId, p, y);
      else jumpTo(p, y);
    },
    [jumpTo, material.id, onOpenOther],
  );

  const addHighlight = useCallback(
    (color: HighlightColor, sel: PdfSelection) =>
      repos.highlights.create({ materialId: material.id, page: sel.page, rects: sel.rects, color, text: sel.text }),
    [repos, material.id],
  );

  const sendToNotes = useCallback(
    async (sel: PdfSelection, existing?: Highlight) => {
      const h = existing ?? (await addHighlight("hl-yellow", sel));
      const y = Math.min(...h.rects.map((r) => r.y));
      // PDF only stays PDF only on a wide screen: the quote lands in the drawer. A phone switches
      // to Notes only, as before (the drawer would cover the PDF there anyway).
      if (layout === "pdf") {
        if (narrow) savePrefs({ layout: "notes" });
        else setDrawerOpen(true);
      }
      withNotes((n) => n.appendQuote(sel.text, sel.page, y));
    },
    [addHighlight, layout, narrow, savePrefs, withNotes],
  );

  const exam = useMemo(
    () =>
      (feed.data?.exams ?? [])
        .filter((e) => e.subjectId === material.subjectId && e.status === "upcoming" && e.startsAt > now)
        .sort((a, b) => a.startsAt - b.startsAt)[0],
    [feed.data, material.subjectId, now],
  );

  const [pdfError, setPdfError] = useState<string | null>(null);
  const revised = material.revisionState === "revised";
  const setRevised = (v: boolean) => void repos.materials.setRevision(material.id, v ? "revised" : "in_progress");

  const getPage = useCallback(() => pageRef.current, []);
  const getPageCount = useCallback(() => pageCountRef.current, []);

  const footer = (
    <div className="mt-16 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-sm">
      <span className="text-text-muted">{revised ? "You marked this as revised." : "Done with this material?"}</span>
      <Button variant={revised ? "quiet" : "primary"} onClick={() => setRevised(!revised)}>
        {revised ? "Mark not revised" : "Mark as revised"}
      </Button>
    </div>
  );
  const editor = host && (
    <SeededNotes
      key={host}
      ref={notes}
      latest={latest}
      getPage={getPage}
      getPageCount={getPageCount}
      onChange={onNotesChange}
      onAnchor={onAnchor}
      onReady={onNotesReady}
      footer={footer}
    />
  );

  return (
    <Shell>
      <StudyTopBar
        visible={barVisible || findOpen}
        subject={subject}
        material={material}
        exam={exam}
        now={now}
        page={page}
        pageCount={pageCount}
        layout={layout}
        narrow={narrow}
        zoom={prefs.zoom}
        dark={theme === "dark"}
        dim={dim}
        timer={timer.timer}
        timerNow={timer.now}
        onBack={() => onExit(fromRef.current)}
        onLayout={setLayout}
        drawerOpen={host === "drawer"}
        onDrawer={toggleNotes}
        railOpen={railOpen}
        onRail={toggleRail}
        findOpen={findOpen}
        findQuery={find?.query ?? ""}
        findSession={find?.session ?? 0}
        findStatus={findStatus}
        findFocus={findFocus}
        onFind={(o) => (o ? openFind() : closeFind())}
        onFindQuery={onFindQuery}
        onFindStep={findStep}
        onZoom={(d) => savePrefs({ zoom: stepZoom(prefs.zoom, d) })}
        onZoomReset={() => savePrefs({ zoom: 1 })}
        onDim={setDim}
        onRevised={setRevised}
        onTimer={{ start: () => timer.start({ subjectId: material.subjectId, materialId: material.id }), pause: timer.pause, resume: timer.resume, reset: timer.reset, stop: timer.stop }}
        onHold={(h) => {
          hold.current = h;
          if (h) showBar();
        }}
      />

      <Group
        id={`study-${material.id}`}
        groupRef={group}
        orientation="horizontal"
        defaultLayout={
          layout === "split" ? { pdf: prefs.split, notes: 100 - prefs.split } : layout === "pdf" ? { pdf: 100, notes: 0 } : { pdf: 0, notes: 100 }
        }
        onLayoutChanged={onLayoutChanged}
        className="h-full"
      >
        <Panel id="pdf" panelRef={pdfPanel} minSize="30%" collapsible collapsedSize="0%" className="study-paper relative h-full">
          {pdfError ? (
            <div className="grid h-full place-items-center p-8 text-center">
              <div className="flex max-w-sm flex-col items-center gap-3">
                <p className="type-section">Can’t open this PDF</p>
                <p className="text-sm text-text-muted">{pdfError} Your notes still work.</p>
              </div>
            </div>
          ) : (
            <PdfViewer
              ref={viewer}
              blob={blob}
              cacheKey={material.id}
              find={layout === "notes" ? null : find}
              onFindStatus={setFindStatus}
              rail={railOpen}
              railOverlay={narrow}
              onRailJumped={() => {
                if (narrow) savePrefs({ rail: false });
              }}
              initialPage={startPage}
              zoom={prefs.zoom}
              padTop={BAR_H + 16}
              highlights={highlights}
              dim={dim && theme === "dark"}
              onReady={(n) => {
                setPageCount(n);
                if (n !== material.pageCount) void repos.materials.update(material.id, { pageCount: n });
              }}
              onError={setPdfError}
              onPageChange={setPage}
              onPagesSeen={(pages) => {
                seenRef.current = pages;
              }}
              onScrollActivity={onScrollActivity}
              onHighlight={(c, sel) => void addHighlight(c, sel)}
              onSendToNotes={(sel, h) => void sendToNotes(sel, h)}
              onRemoveHighlight={(h) => void repos.highlights.remove(h.id)}
            />
          )}
        </Panel>

        <Separator
          className="study-divider group relative w-2 shrink-0 bg-transparent outline-none"
          onDoubleClick={() => {
            savePrefs({ split: SPLIT_DEFAULT });
            group.current?.setLayout({ pdf: SPLIT_DEFAULT, notes: 100 - SPLIT_DEFAULT });
          }}
          aria-label="Resize panes. Double-click to reset to 60/40"
        >
          <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border transition-colors group-hover:bg-border-strong group-data-[separator=active]:bg-accent group-focus-visible:bg-accent" />
        </Separator>

        <Panel id="notes" panelRef={notesPanel} minSize="25%" collapsible collapsedSize="0%" className="relative h-full">
          {layout !== "pdf" && <StudyNudge placement="notes" top={BAR_H + 12} />}
          <div ref={notesPane} className="h-full overflow-y-auto" style={{ overscrollBehavior: "contain" }}>
            <div className="mx-auto max-w-2xl px-6 pb-24 sm:px-10" style={{ paddingTop: BAR_H + 24 }}>
              {host === "panel" && editor}
            </div>
          </div>
        </Panel>
      </Group>
      {layout === "pdf" && !drawerOpen && <StudyNudge placement="edge" top={BAR_H + 12} />}
      {/* Leaving PDF only unmounts this whole presence at once (no exit slide), so the drawer's
          editor is gone before the pane's one mounts: there are never two. */}
      {layout === "pdf" && (
        <AnimatePresence>
          {drawerOpen && (
            <NotesDrawer
              key="drawer"
              width={prefs.drawer}
              narrow={narrow}
              top={BAR_H}
              page={page}
              onClose={closeDrawer}
              onResize={(w) => savePrefs({ drawer: w })}
            >
              <StudyNudge placement="notes" top={BAR_H + 12} />
              {host === "drawer" && editor}
            </NotesDrawer>
          )}
        </AnimatePresence>
      )}
    </Shell>
  );
}

const EMPTY_HL: Highlight[] = [];

/**
 * The notes as they are right now, and where the cursor is. A class instance (like the
 * editor's EditorBridge) so it can be updated from the editor's callbacks without a re-render.
 */
class LatestNotes {
  private doc: JSONContent | null;
  private cursor: number | undefined;
  constructor(doc: JSONContent | null) {
    this.doc = doc;
  }
  setDoc(doc: JSONContent) {
    this.doc = doc;
  }
  setCursor(pos: number) {
    this.cursor = pos;
  }
  read() {
    return { doc: this.doc, cursor: this.cursor };
  }
}

/** NotesEditor seeded from LatestNotes when it mounts: each move between pane and drawer picks up where the last one stopped. */
function SeededNotes({
  latest,
  ...props
}: Omit<React.ComponentProps<typeof NotesEditor>, "initialDoc" | "initialSelection" | "onSelection"> & { latest: LatestNotes }) {
  const [seed] = useState(() => latest.read());
  return (
    <NotesEditor
      {...props}
      initialDoc={seed.doc}
      initialSelection={seed.cursor}
      onSelection={(pos) => latest.setCursor(pos)}
    />
  );
}

/**
 * Full-window container over the app shell. While it is up, <html data-study> turns the desk
 * behind everything into plain paper (no dots, no grain): what shows for a moment as the page
 * dims on the way in (PLAN_V2_MOTION §3). Set in a layout effect, so it is in place before the
 * browser takes the transition's new snapshot.
 */
function Shell({ children }: { children: React.ReactNode }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.study = "";
    return () => {
      delete root.dataset.study;
    };
  }, []);
  return (
    // overflow-clip, not hidden: a hidden box can still be scrolled by script, and the editor's
    // scrollIntoView did that while the notes drawer was sliding in, shifting the whole screen
    <div className="study-root fixed inset-0 z-40 overflow-clip bg-bg" style={{ borderRadius: 0 }}>
      {children}
    </div>
  );
}

function Missing({ title, line, href }: { title: string; line: string; href: string }) {
  return (
    <section className="flex flex-col gap-4 p-8 pt-16">
      <h1 className="type-display">{title}</h1>
      <p className="max-w-xl text-text-muted">{line}</p>
      <ButtonLink href={href} className="w-fit">
        ← Back to the subject
      </ButtonLink>
    </section>
  );
}
