"use client";

import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { AnimatePresence, motion } from "motion/react";
import { ViewTransition, useLayoutEffect, useRef, useState } from "react";
import type { Exam, Material, Subject } from "@/lib/db/types";
import { formatTimer, remainingMs, type FocusTimer } from "@/lib/study/focus-timer";
import type { StudyLayout } from "@/lib/study/layout";
import { studyTitleName } from "@/lib/routes";
import { formatExamUntil } from "@/lib/schedule/format";
import { useTransition } from "@/lib/use-transition";
import { NOTES_DRAWER_ID } from "./notes-drawer";
import { FIND_BAR_ID, PdfFindBar, SearchIcon, type FindGeometry } from "./pdf-find-bar";
import { THUMB_RAIL_ID } from "./thumb-rail";
import type { FindStatus } from "./use-pdf-find";
import { PulseDot } from "./study-presence";

const iconBtn =
  "grid size-9 place-items-center rounded-pill text-text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40";
const menu = "surface-pop z-50 min-w-52 rounded-card border border-border-strong bg-surface-3 p-1.5 shadow-elev-3";
const menuItem =
  "flex cursor-pointer select-none items-center justify-between gap-6 rounded-chip px-3 py-2 text-sm text-text-muted outline-none data-[highlighted]:bg-surface-2 data-[highlighted]:text-text";

export interface TopBarProps {
  visible: boolean;
  subject: Subject;
  material: Material;
  exam?: Exam;
  now: number;
  page: number;
  pageCount: number;
  layout: StudyLayout;
  narrow: boolean;
  zoom: number;
  dark: boolean;
  dim: boolean;
  timer: FocusTimer;
  timerNow: number;
  onBack: () => void;
  onLayout: (l: StudyLayout) => void;
  /** PDF-only layout: the notes drawer's state and its toggle (⌘J) */
  drawerOpen: boolean;
  onDrawer: () => void;
  /** the thumbnail rail (⌥⌘T) */
  railOpen: boolean;
  onRail: () => void;
  /** ⌘F: whether the search bar is open, its status, and its controls */
  findOpen: boolean;
  /** what the search holds when the bar opens (a ⌘K hit opens it already filled), and which opening this is */
  findQuery: string;
  findSession: number;
  findStatus: FindStatus;
  findFocus: number;
  onFind: (open: boolean) => void;
  onFindQuery: (q: string) => void;
  onFindStep: (dir: 1 | -1) => void;
  onZoom: (dir: 1 | -1) => void;
  onZoomReset: () => void;
  onDim: (v: boolean) => void;
  onRevised: (revised: boolean) => void;
  onTimer: { start: () => void; pause: () => void; resume: () => void; stop: () => void };
  /** the bar must stay while the pointer, focus or a menu is inside it */
  onHold: (hold: boolean) => void;
}

/**
 * Slim top bar (blueprint §D1): back, title, page indicator, layout toggle, focus
 * timer, Pulse dot; exam chip when the subject has one. Desaturated chrome. Hides
 * itself after 2s of reading; returns on pointer-near-top or any key.
 */
export function StudyTopBar(p: TopBarProps) {
  const drop = useTransition("snappy");
  const color = `var(--${p.subject.color})`;
  const layouts: Array<{ id: StudyLayout; label: string; icon: React.ReactNode }> = [
    { id: "split", label: "Split", icon: <SplitIcon /> },
    { id: "pdf", label: "PDF only", icon: <PdfIcon /> },
    { id: "notes", label: "Notes only", icon: <NotesIcon /> },
  ];
  const shown = p.narrow ? layouts.filter((l) => l.id !== "split") : layouts;

  // ---- the search bar grows out of the magnifier: to its left on a wide bar (the controls on
  // the right stay usable), across the whole bar when there isn't room for a usable field
  const bar = useRef<HTMLDivElement>(null);
  const magnifier = useRef<HTMLButtonElement>(null);
  // phones: no room for a magnifier next to the title, so Find lives in the ⋯ menu and the bar
  // grows out of that button. It opens once the menu has closed, so the field keeps the focus.
  const options = useRef<HTMLButtonElement>(null);
  const findFromMenu = useRef(false);
  const [geometry, setGeometry] = useState<FindGeometry | null>(null);
  useLayoutEffect(() => {
    // measured before paint when it opens, and again if the window resizes while it is open.
    // Cleared on close: the closing bar keeps the props it last rendered with, and a reopening
    // never starts from a stale place.
    const measure = () => {
      let g: FindGeometry | null = null;
      const b = bar.current?.getBoundingClientRect();
      const m = (magnifier.current ?? options.current)?.getBoundingClientRect();
      if (p.findOpen && b && m) {
        const from = { left: m.left - b.left, right: m.right - b.left };
        const room = from.right - 52; // keep the back button clear
        g = room >= 320 ? { left: from.right - Math.min(440, room), width: Math.min(440, room), from } : { left: 8, width: b.width - 16, from };
      }
      setGeometry(g);
    };
    measure();
    if (!p.findOpen || !bar.current) return;
    const ro = new ResizeObserver(measure);
    ro.observe(bar.current);
    return () => ro.disconnect();
  }, [p.findOpen, p.narrow]);

  return (
    <motion.header
      initial={false}
      animate={p.visible ? { y: 0, opacity: 1 } : { y: "-100%", opacity: 0 }}
      transition={p.visible ? drop : { duration: 0.18 }}
      onPointerEnter={() => p.onHold(true)}
      onPointerLeave={() => p.onHold(false)}
      onFocus={() => p.onHold(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) p.onHold(false);
      }}
      className="absolute inset-x-0 top-0 z-30 border-b border-border bg-bg/90 backdrop-blur-md"
      style={{ filter: "saturate(0.3)" }}
      aria-hidden={!p.visible || undefined}
    >
      <div ref={bar} className="relative flex h-14 items-center gap-2 px-2 sm:gap-3 sm:px-3">
        <button type="button" onClick={p.onBack} className={iconBtn} aria-label={`Back to ${p.subject.name}`}>
          <span aria-hidden>‹</span>
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <TitleLine color={color} subjectName={p.subject.name} title={p.material.title} materialId={p.material.id} />
          {p.exam && (
            <span className="hidden shrink-0 rounded-pill border border-border px-2.5 py-0.5 text-xs text-text-muted lg:inline">
              {p.exam.title} · {formatExamUntil(p.exam.startsAt, p.now)}
            </span>
          )}
        </div>

        <span className="tabular hidden shrink-0 text-xs text-text-muted sm:inline" aria-live="off">
          p.{p.page} / {p.pageCount || "…"}
        </span>

        {p.layout !== "notes" && !p.narrow && (
          <button
            type="button"
            onClick={p.onRail}
            aria-expanded={p.railOpen}
            aria-controls={p.railOpen ? THUMB_RAIL_ID : undefined}
            aria-label="Page thumbnails (⌥⌘T)"
            title={`${p.railOpen ? "Hide" : "Show"} page thumbnails — ⌥⌘T`}
            className={`${iconBtn} shrink-0 ${p.railOpen ? "bg-surface-2 text-text" : ""}`}
          >
            <RailIcon />
          </button>
        )}

        {p.layout !== "notes" && !p.narrow && (
          <button
            ref={magnifier}
            type="button"
            onClick={() => p.onFind(!p.findOpen)}
            aria-expanded={p.findOpen}
            aria-controls={p.findOpen ? FIND_BAR_ID : undefined}
            aria-label="Find in PDF (⌘F)"
            title="Find in PDF — ⌘F"
            className={`${iconBtn} shrink-0`}
          >
            <SearchIcon />
          </button>
        )}

        <div role="group" aria-label="Layout" className="flex shrink-0 items-center rounded-pill border border-border p-0.5">
          {shown.map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={p.layout === l.id}
              aria-label={`${l.label} (⌘\\ cycles)`}
              title={`${l.label} — ⌘\\ cycles`}
              onClick={() => p.onLayout(l.id)}
              className={`grid size-8 place-items-center rounded-pill transition-colors ${
                p.layout === l.id ? "bg-surface-2 text-text" : "text-text-faint hover:text-text"
              }`}
            >
              {l.icon}
            </button>
          ))}
        </div>

        {/* phones have "Notes only" instead: a drawer there would cover all but a sliver anyway */}
        {p.layout === "pdf" && !p.narrow && (
          <button
            type="button"
            onClick={p.onDrawer}
            aria-expanded={p.drawerOpen}
            aria-controls={p.drawerOpen ? NOTES_DRAWER_ID : undefined}
            aria-label="Notes drawer (⌘J)"
            title={`${p.drawerOpen ? "Close" : "Open"} notes — ⌘J`}
            className={`${iconBtn} shrink-0 ${p.drawerOpen ? "bg-surface-2 text-text" : ""}`}
          >
            <DrawerIcon />
          </button>
        )}

        <TimerButton timer={p.timer} now={p.timerNow} actions={p.onTimer} />

        <Dropdown.Root onOpenChange={p.onHold}>
          <Dropdown.Trigger ref={options} className={iconBtn} aria-label="Study options">
            <span aria-hidden>⋯</span>
          </Dropdown.Trigger>
          <Dropdown.Portal>
            <Dropdown.Content
              align="end"
              sideOffset={8}
              className={menu}
              onCloseAutoFocus={(e) => {
                if (!findFromMenu.current) return;
                findFromMenu.current = false;
                e.preventDefault();
                p.onFind(true);
              }}
            >
              {p.narrow && p.layout !== "notes" && (
                <>
                  <Dropdown.Item className={menuItem} onSelect={() => (findFromMenu.current = true)}>
                    Find in PDF
                  </Dropdown.Item>
                  <Dropdown.Item className={menuItem} onSelect={p.onRail}>
                    {p.railOpen ? "Hide page thumbnails" : "Page thumbnails"}
                  </Dropdown.Item>
                  <Dropdown.Separator className="my-1.5 h-px bg-border" />
                </>
              )}
              <Dropdown.Item className={menuItem} onSelect={() => p.onRevised(p.material.revisionState !== "revised")}>
                {p.material.revisionState === "revised" ? "Mark not revised" : "Mark as revised"}
                {p.material.revisionState === "revised" && <span className="text-xs text-text-faint">revised</span>}
              </Dropdown.Item>
              <Dropdown.Separator className="my-1.5 h-px bg-border" />
              <Dropdown.Item className={menuItem} onSelect={(e) => (e.preventDefault(), p.onZoom(1))}>
                Zoom in <kbd className="text-xs text-text-faint">⌘+</kbd>
              </Dropdown.Item>
              <Dropdown.Item className={menuItem} onSelect={(e) => (e.preventDefault(), p.onZoom(-1))}>
                Zoom out <kbd className="text-xs text-text-faint">⌘−</kbd>
              </Dropdown.Item>
              <Dropdown.Item className={menuItem} onSelect={p.onZoomReset} disabled={p.zoom === 1}>
                Fit width <span className="tabular text-xs text-text-faint">{Math.round(p.zoom * 100)}%</span>
              </Dropdown.Item>
              {p.dark && (
                <Dropdown.CheckboxItem className={menuItem} checked={p.dim} onCheckedChange={p.onDim}>
                  Dimmed paper
                  <Dropdown.ItemIndicator>✓</Dropdown.ItemIndicator>
                </Dropdown.CheckboxItem>
              )}
            </Dropdown.Content>
          </Dropdown.Portal>
        </Dropdown.Root>

        <PulseDot onOpenChange={p.onHold} />

        <AnimatePresence>
          {p.findOpen && geometry && (
            <PdfFindBar
              key="find"
              initialQuery={p.findQuery}
              session={p.findSession}
              geometry={geometry}
              status={p.findStatus}
              focusSignal={p.findFocus}
              onQuery={p.onFindQuery}
              onStep={p.onFindStep}
              onClose={() => p.onFind(false)}
            />
          )}
        </AnimatePresence>
      </div>
    </motion.header>
  );
}

/** The subject dot and "Subject · Title", shared with the loading bar so the two line up exactly. */
function TitleLine({ color, subjectName, title, materialId }: { color: string; subjectName?: string; title: string; materialId: string }) {
  return (
    <>
      <span className="size-2 shrink-0 rounded-pill" style={{ background: color }} aria-hidden />
      <p className="min-w-0 truncate text-sm">
        {subjectName && <span className="hidden text-text-muted sm:inline">{subjectName} · </span>}
        {/* a ⌘K hit inside this PDF flies its title here (command-palette.tsx) */}
        <ViewTransition name={studyTitleName(materialId)} share="morph-text" default="none">
          <span className="font-medium">{title}</span>
        </ViewTransition>
      </p>
    </>
  );
}

/**
 * The top bar's left half while Study is still loading, for a visit that knows its title in
 * advance (a ⌘K hit). The navigation's commit only has the loading screen in it, so the title
 * the hit flies into has to be there already; the real bar then takes its place pixel for pixel.
 */
export function StudyTopBarLoading({ color, subjectName, title, materialId }: { color: string; subjectName?: string; title: string; materialId: string }) {
  return (
    <header className="absolute inset-x-0 top-0 z-30 border-b border-border bg-bg/90 backdrop-blur-md" style={{ filter: "saturate(0.3)" }}>
      <div className="relative flex h-14 items-center gap-2 px-2 sm:gap-3 sm:px-3">
        <span className={iconBtn} aria-hidden>
          ‹
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <TitleLine color={color} subjectName={subjectName} title={title} materialId={materialId} />
        </div>
      </div>
    </header>
  );
}

function TimerButton({
  timer,
  now,
  actions,
}: {
  timer: FocusTimer;
  now: number;
  actions: TopBarProps["onTimer"];
}) {
  const ms = remainingMs(timer, now);
  if (timer.phase === "idle") {
    return (
      <button
        type="button"
        onClick={actions.start}
        className="tabular inline-flex h-9 shrink-0 items-center gap-2 rounded-pill border border-border px-3 text-xs text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
        aria-label={`${formatTimer(ms)}, start a focus block`}
      >
        <span className="size-1.5 rounded-pill bg-text-faint" aria-hidden />
        {formatTimer(ms)}
      </button>
    );
  }
  const label =
    timer.phase === "break" ? `Break, ${formatTimer(ms)} left` : timer.phase === "paused" ? `Focus paused at ${formatTimer(ms)}` : `Focusing, ${formatTimer(ms)} left`;
  return (
    <span className="inline-flex shrink-0 items-center rounded-pill border border-border">
      <button
        type="button"
        onClick={timer.phase === "focus" ? actions.pause : timer.phase === "paused" ? actions.resume : actions.stop}
        aria-label={`${label}. ${timer.phase === "focus" ? "Pause" : timer.phase === "paused" ? "Resume" : "End break"}`}
        className="tabular inline-flex h-9 items-center gap-2 rounded-l-pill pl-3 pr-2 text-xs transition-colors hover:bg-surface-2"
        style={{ color: timer.phase === "break" ? "var(--text-muted)" : "var(--text)" }}
      >
        <span
          className="size-1.5 rounded-pill"
          style={{ background: timer.phase === "break" ? "var(--subject-5)" : timer.phase === "paused" ? "var(--text-faint)" : "var(--accent)" }}
          aria-hidden
        />
        {timer.phase === "break" ? "Break " : ""}
        {formatTimer(ms)}
      </button>
      <button
        type="button"
        onClick={actions.stop}
        aria-label="Stop the timer"
        className="grid h-9 w-7 place-items-center rounded-r-pill text-text-faint hover:bg-surface-2 hover:text-text"
      >
        <span aria-hidden className="text-xs">✕</span>
      </button>
    </span>
  );
}

const svg = { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.4, "aria-hidden": true } as const;
function SplitIcon() {
  return (
    <svg {...svg}>
      <rect x="2" y="3" width="12" height="10" rx="2" />
      <path d="M9.5 3v10" />
    </svg>
  );
}
function PdfIcon() {
  return (
    <svg {...svg}>
      <rect x="3.5" y="2" width="9" height="12" rx="1.5" />
      <path d="M6 5.5h4M6 8h4M6 10.5h2.5" />
    </svg>
  );
}
function RailIcon() {
  return (
    <svg {...svg}>
      <rect x="2" y="3" width="12" height="10" rx="2" />
      <path d="M6.5 3v10M3.75 5.5h1M3.75 8h1M3.75 10.5h1" />
    </svg>
  );
}
function DrawerIcon() {
  return (
    <svg {...svg}>
      <rect x="2" y="3" width="12" height="10" rx="2" />
      <path d="M9.5 3v10M11.25 6h1.25M11.25 8.5h1.25" />
    </svg>
  );
}
function NotesIcon() {
  return (
    <svg {...svg}>
      <path d="M3 4h10M3 7h10M3 10h6" />
      <path d="M11 11.5l1.5-1.5 1.5 1.5-1.5 1.5z" />
    </svg>
  );
}
