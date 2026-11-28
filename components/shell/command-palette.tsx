"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { AnimatePresence, motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, ViewTransition, useEffect, useMemo, useState } from "react";
import { getRepositories } from "@/lib/repositories";
import { studyHref, studyTitleName } from "@/lib/routes";
import { buildSearchIndex, searchEntries, searchPages, type SearchEntry, type SearchHit } from "@/lib/search";
import { useStudyEntry } from "@/lib/study/return";
import { normalizeText } from "@/lib/search/text";
import { usePrefs } from "@/lib/prefs";
import { NAV, useShell, type QuickAddKind } from "@/lib/shell";
import { useSurface } from "@/lib/surfaces";
import { useTransition } from "@/lib/use-transition";
import { ArrowIcon, SearchIcon } from "./icons";
import { useFocusReturn } from "@/lib/use-focus-return";

interface Action {
  id: string;
  group: string;
  label: string;
  hint: string;
  /** extra words that should find this action */
  keywords?: string;
  run: () => void;
}

const KIND_LABEL: Record<SearchEntry["kind"], string> = { subject: "Subject", material: "PDF", note: "Notes", page: "Page" };
const HEADINGS =
  "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-text-faint";

/** Wrap each occurrence of a query word in <mark>, accent/case-insensitively. */
function Highlight({ text, tokens }: { text: string; tokens: string[] }) {
  if (tokens.length === 0) return <>{text}</>;
  const lower = normalizeText(text);
  // normalizeText can change lengths (accents, collapsed spaces); only highlight when it didn't
  if (lower.length !== text.length) return <>{text}</>;
  const marks = new Array<boolean>(text.length).fill(false);
  for (const t of tokens) {
    let from = 0;
    for (;;) {
      const i = lower.indexOf(t, from);
      if (i === -1) break;
      for (let k = i; k < i + t.length; k++) marks[k] = true;
      from = i + t.length;
    }
  }
  const out: React.ReactNode[] = [];
  let i = 0;
  while (i < text.length) {
    let j = i;
    while (j < text.length && marks[j] === marks[i]) j++;
    const chunk = text.slice(i, j);
    out.push(marks[i] ? <mark key={i} className="rounded-sm bg-transparent font-medium text-accent">{chunk}</mark> : <Fragment key={i}>{chunk}</Fragment>);
    i = j;
  }
  return <>{out}</>;
}

/**
 * ⌘K: jump anywhere, search subjects, PDFs and the text of your notes, and quick-add a
 * deadline, exam, subject or PDF. The index is read once each time the palette opens
 * (not live: notes autosave every half second), so search is instant and costs nothing
 * while it's closed. Choreography ported from Motion UI "command-palette".
 */
export function CommandPalette() {
  const open = useShell((s) => s.paletteOpen);
  const setOpen = useShell((s) => s.setPaletteOpen);
  const toggle = useShell((s) => s.togglePalette);
  const router = useRouter();
  const surface = useSurface("dialog");
  const focusReturn = useFocusReturn();
  const slide = useTransition("snappy");
  const { theme, mode, hold, setMode, toggleTheme, reducedMotion, setReducedMotion } = usePrefs();
  const [value, setValue] = useState("");
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<SearchEntry[]>([]);
  const [resume, setResume] = useState<{ title: string; subjectName: string; href: string } | null>(null);
  // A PDF hit flies its title into Study's top bar (PLAN_V2_MOTION §4). The palette stays open
  // through that navigation, and everything about the flight hangs off the path: the commit that
  // shows Study is the one that changes it, so the row drops its name in the very update that
  // mounts Study's title with it (that's what React pairs) and the palette hides in it too.
  const pathname = usePathname();
  const [openedAt, setOpenedAt] = useState(pathname);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpenedAt(pathname);
  }
  const away = open && pathname !== openedAt;
  useEffect(() => {
    if (!away) return;
    const id = setTimeout(() => setOpen(false), 0); // landed: close it for real
    return () => clearTimeout(id);
  }, [away, setOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        // not during onboarding (the study overlay hides the shell chrome too, but ⌘K stays useful there)
        if (window.location.pathname.startsWith("/onboarding") && !useShell.getState().chromeRevealed) return;
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  // read the searchable data each time the palette opens
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      try {
        const repos = getRepositories();
        const snap = await repos.search.snapshot();
        const last = await repos.studySessions.latest();
        const m = last ? snap.materials.find((x) => x.id === last.materialId) : undefined;
        const s = m ? snap.subjects.find((x) => x.id === m.subjectId) : undefined;
        if (cancelled) return;
        setIndex(buildSearchIndex(snap));
        setResume(m && s ? { title: m.title, subjectName: s.name, href: studyHref(s.id, m.id) } : null);
        // the "continue" row arrives after cmdk picked its first row; start on it
        if (m && s) setValue((v) => (v === "" || v === "go-Today" ? "resume" : v));
      } catch {
        if (!cancelled) setIndex([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  const close = () => setOpen(false);
  const go = (href: string) => {
    close();
    router.push(href);
  };
  /**
   * Open Study on a page hit, with ⌘F looking for the words. The palette stays mounted for this
   * one navigation but hides, and the chosen row's title drops its name in the same transition
   * that mounts Study's title with it, so React flies one into the other. Already on that PDF:
   * no flight (the name would be on screen twice), Study just jumps.
   */
  const openPage = (h: SearchHit) => {
    const { materialId, page } = h.entry;
    if (!materialId || !page) return;
    useStudyEntry.getState().open({ materialId, page, find: h.find, title: h.entry.title });
    if (pathname === h.entry.href) return close();
    router.push(h.entry.href);
  };
  const quick = (k: QuickAddKind) => () => {
    close();
    useShell.getState().setQuickAdd(k);
  };

  const actions: Action[] = [
    ...(resume ? [{ id: "resume", group: "Jump back in", label: `Continue: ${resume.title}`, hint: resume.subjectName, keywords: "resume study continue last", run: () => go(resume.href) }] : []),
    ...NAV.map((n) => ({ id: `go-${n.label}`, group: "Go to", label: n.label, hint: "Open", keywords: "go open page", run: () => go(n.href) })),
    { id: "go-Pulse", group: "Go to", label: "Pulse", hint: "Open", keywords: "go open page inbox reminders notifications bell", run: () => go("/pulse") },
    { id: "go-focus", group: "Go to", label: "Focus mode", hint: "A full-screen focus timer", keywords: "focus pomodoro timer deep work concentrate", run: () => go("/focus") },
    { id: "add-deadline", group: "Quick add", label: "Add deadline", hint: "Assignment, record, submission", keywords: "new create due assignment homework", run: quick("deadline") },
    { id: "add-exam", group: "Quick add", label: "Add exam", hint: "Midsem, final, quiz", keywords: "new create test midsem viva", run: quick("exam") },
    { id: "add-extra", group: "Quick add", label: "Extra class…", hint: "A one-off class", keywords: "new create extra additional makeup make-up class lecture lab one-off", run: quick("extra") },
    { id: "add-subject", group: "Quick add", label: "Add subject", hint: "New course", keywords: "new create course", run: quick("subject") },
    { id: "add-pdf", group: "Quick add", label: "Import PDFs", hint: "Into a subject and unit", keywords: "upload add material file notes slides laptop", run: quick("upload") },
    { id: "backup", group: "Your data", label: "Back up & storage…", hint: "Export or restore", keywords: "backup export import restore save download zip storage", run: () => { close(); useShell.getState().setBackupOpen(true); } },
    {
      id: "pref-theme",
      group: "Preferences",
      label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme",
      hint: mode === "auto" ? (hold ? "Back to the sun" : `Until ${theme === "light" ? "sunset" : "sunrise"}`) : "Theme",
      keywords: "appearance dark light auto sun",
      run: () => {
        toggleTheme();
        close();
      },
    },
    {
      id: "pref-auto",
      group: "Preferences",
      label: mode === "auto" ? "Stop following the sun" : "Follow the sun (Auto theme)",
      hint: "Theme",
      keywords: "appearance auto sunrise sunset day night",
      run: () => {
        setMode(mode === "auto" ? theme : "auto");
        close();
      },
    },
    {
      id: "pref-motion",
      group: "Preferences",
      label: reducedMotion ? "Turn reduced motion off" : "Turn reduced motion on",
      hint: "Motion",
      keywords: "animation accessibility",
      run: () => {
        setReducedMotion(!reducedMotion);
        close();
      },
    },
  ];

  const tokens = useMemo(() => normalizeText(query).split(" ").filter(Boolean), [query]);
  const hits = useMemo<SearchHit[]>(() => searchEntries(index, query, 8), [index, query]);
  const pageHits = useMemo<SearchHit[]>(() => searchPages(index, query), [index, query]);
  const shownActions = tokens.length === 0 ? actions : actions.filter((a) => tokens.every((t) => normalizeText(`${a.label} ${a.keywords ?? ""} ${a.group}`).includes(t)));
  const actionGroups = Array.from(new Set(shownActions.map((a) => a.group)));
  const hitGroups = (["subject", "material", "note"] as const).filter((k) => hits.some((h) => h.entry.kind === k));
  const empty = hits.length === 0 && pageHits.length === 0 && shownActions.length === 0;

  const row = "relative flex cursor-pointer items-center justify-between gap-4 rounded-card px-3 py-2.5 text-sm text-text-muted data-[selected=true]:text-text";
  const selectedBg = (id: string) =>
    value === id ? <motion.span layoutId="cmdk-highlight" className="absolute inset-0 rounded-card bg-surface-2" transition={slide} /> : null;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setQuery("");
          setValue("");
        }
      }}
    >
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[14vh] backdrop-blur-sm"
                {...surface.scrim}
              >
                <Dialog.Content asChild forceMount aria-describedby={undefined} {...focusReturn}>
                  <motion.div
                    className="w-full max-w-xl surface-l4 overflow-hidden rounded-panel border border-border-strong"
                    data-top=""
                    {...surface.panel}
                    /* top-anchored: it grows down from its top edge. Hidden (not closed) during a PDF hit's flight. */
                    style={{ transformOrigin: "50% 0%", visibility: away ? "hidden" : undefined }}
                  >
                    <Dialog.Title className="sr-only">Command palette</Dialog.Title>
                    <Command value={value} onValueChange={setValue} shouldFilter={false} loop label="Command palette" className="flex flex-col">
                      <div className="flex items-center gap-3 border-b border-border px-4">
                        <SearchIcon className="shrink-0 text-text-faint" />
                        <Command.Input
                          value={query}
                          onValueChange={setQuery}
                          placeholder="Search subjects, PDFs, notes — or add something…"
                          className="h-12 flex-1 bg-transparent text-base text-text placeholder:text-text-faint focus-visible:outline-none"
                        />
                        <kbd className="tabular rounded-chip border border-border px-1.5 py-0.5 text-xs text-text-faint">esc</kbd>
                      </div>
                      <Command.List className="max-h-[min(26rem,60vh)] overflow-y-auto p-2">
                        {empty && <Command.Empty className="px-3 py-8 text-center text-sm text-text-muted">Nothing matches “{query}”.</Command.Empty>}

                        {hitGroups.map((kind) => (
                          <Command.Group key={kind} heading={kind === "subject" ? "Subjects" : kind === "material" ? "PDFs" : "In your notes"} className={HEADINGS}>
                            {hits
                              .filter((h) => h.entry.kind === kind)
                              .map((h) => (
                                <Command.Item key={h.entry.id} value={h.entry.id} onSelect={() => go(h.entry.href)} className={row}>
                                  {selectedBg(h.entry.id)}
                                  <span className="relative flex min-w-0 items-start gap-3">
                                    <span className="mt-1.5 size-2 shrink-0 rounded-pill" style={{ background: h.entry.color ? `var(--${h.entry.color})` : "var(--text-faint)" }} aria-hidden />
                                    <span className="min-w-0">
                                      <span className="block truncate text-text">
                                        <Highlight text={h.entry.title} tokens={tokens} />
                                      </span>
                                      {h.snippet ? (
                                        <span className="block truncate text-xs text-text-muted">
                                          {h.snippet.before}
                                          <mark className="rounded-sm bg-transparent font-medium text-accent">{h.snippet.match}</mark>
                                          {h.snippet.after}
                                        </span>
                                      ) : h.entry.subtitle ? (
                                        <span className="block truncate text-xs text-text-faint">
                                          <Highlight text={h.entry.subtitle} tokens={tokens} />
                                        </span>
                                      ) : null}
                                    </span>
                                  </span>
                                  <span className="relative flex shrink-0 items-center gap-1.5 text-xs text-text-faint">
                                    {KIND_LABEL[h.entry.kind]}
                                    <ArrowIcon width={14} height={14} />
                                  </span>
                                </Command.Item>
                              ))}
                          </Command.Group>
                        ))}

                        {pageHits.length > 0 && (
                          <Command.Group heading="In your PDFs" className={HEADINGS}>
                            {pageHits.map((h) => {
                              const fly = value === h.entry.id && !away && pathname !== h.entry.href;
                              return (
                                <Command.Item key={h.entry.id} value={h.entry.id} onSelect={() => openPage(h)} className={row}>
                                  {selectedBg(h.entry.id)}
                                  <span className="relative flex min-w-0 items-start gap-3">
                                    <span className="mt-1.5 size-2 shrink-0 rounded-pill" style={{ background: h.entry.color ? `var(--${h.entry.color})` : "var(--text-faint)" }} aria-hidden />
                                    <span className="min-w-0">
                                      <span className="flex min-w-0">
                                        {/* Only the selected row carries the name (one PDF can have two hits here). Choosing it
                                            unmounts the named wrapper in the navigation's transition: that's what pairs it
                                            with Study's title (a name merely changing wouldn't). */}
                                        {fly ? (
                                          <ViewTransition name={studyTitleName(h.entry.materialId!)} share="morph-text" default="none">
                                            <span className="min-w-0 truncate text-text">{h.entry.title}</span>
                                          </ViewTransition>
                                        ) : (
                                          <span className="min-w-0 truncate text-text">{h.entry.title}</span>
                                        )}
                                      </span>
                                      {h.snippet && (
                                        <span className="block truncate text-xs text-text-muted">
                                          {h.snippet.before}
                                          <mark className="rounded-sm bg-transparent font-medium text-accent">{h.snippet.match}</mark>
                                          {h.snippet.after}
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                  <span className="relative flex shrink-0 items-center gap-1.5 text-xs text-text-faint">
                                    <span className="tabular rounded-chip border border-border px-1.5 py-0.5 text-text-muted">p. {h.entry.page}</span>
                                    <ArrowIcon width={14} height={14} />
                                  </span>
                                </Command.Item>
                              );
                            })}
                          </Command.Group>
                        )}

                        {actionGroups.map((g) => (
                          <Command.Group key={g} heading={g} className={HEADINGS}>
                            {shownActions
                              .filter((a) => a.group === g)
                              .map((a) => (
                                <Command.Item key={a.id} value={a.id} onSelect={a.run} className={row}>
                                  {selectedBg(a.id)}
                                  <span className="relative truncate">{a.label}</span>
                                  <span className="relative flex shrink-0 items-center gap-1.5 text-xs text-text-faint">
                                    <span className="hidden truncate sm:inline">{a.hint}</span>
                                    <ArrowIcon width={14} height={14} />
                                  </span>
                                </Command.Item>
                              ))}
                          </Command.Group>
                        ))}
                      </Command.List>
                    </Command>
                  </motion.div>
                </Dialog.Content>
              </motion.div>
            </Dialog.Overlay>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
