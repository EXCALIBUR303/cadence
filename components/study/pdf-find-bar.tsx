"use client";

import { motion, useAnimate, usePresence } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { RollingNumber } from "@/components/motion/rolling-number";
import { PANEL_MS, exitAfter, springs, tweens } from "@/lib/motion";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import type { FindStatus } from "./use-pdf-find";

export const FIND_BAR_ID = "study-pdf-find";
const QUERY_MS = 120;

/** Where the bar sits in the top bar, and the magnifier it grows out of (both in top-bar px). */
export interface FindGeometry {
  left: number;
  width: number;
  from: { left: number; right: number };
}

/**
 * The ⌘F bar (PLAN_V2 §3.5, PLAN_V2_MOTION §4). It opens out of the magnifier with a clip-path
 * reveal (nothing around it moves), shows "3 of 41" and a 2 px line while pages are still being
 * read, and closes back into the icon. Enter / Shift+Enter move through matches; Esc closes.
 * Mounted inside <AnimatePresence> by the top bar.
 */
export function PdfFindBar({
  geometry,
  initialQuery,
  session,
  status,
  focusSignal,
  onQuery,
  onStep,
  onClose,
}: {
  geometry: FindGeometry;
  /** already searching for this when it opens (a ⌘K hit in this PDF) */
  initialQuery: string;
  /** a new search handed in while the bar is open (⌘K over this PDF) replaces what's typed */
  session: number;
  status: FindStatus;
  /** bumps when ⌘F is pressed while the bar is already open: focus and select the field again */
  focusSignal: number;
  onQuery: (q: string) => void;
  onStep: (dir: 1 | -1) => void;
  onClose: () => void;
}) {
  const allowed = useMotionAllowed();
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const [isPresent, safeToRemove] = usePresence();
  const { left, width, from } = geometry;
  const closed = `inset(0px ${Math.max(0, left + width - from.right)}px 0px ${Math.max(0, from.left - left)}px round 18px)`;
  const opened = "inset(0px 0px 0px 0px round 18px)";

  useEffect(() => {
    const el = scope.current;
    if (!el) return;
    if (isPresent) {
      if (allowed) void animate(el, { clipPath: [closed, opened], opacity: 1 }, springs.panel);
      else void animate(el, { clipPath: opened, opacity: [0, 1] }, tweens.fade);
    } else {
      const out = allowed ? animate(el, { clipPath: closed }, exitAfter(PANEL_MS)) : animate(el, { opacity: 0 }, tweens.fade);
      void out.then(() => safeToRemove?.());
    }
    // the geometry is fixed for one opening; only presence drives this
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPresent]);

  // the field updates the search a moment after typing stops; Enter sends what's typed at once
  // The count always describes the query the viewer has (`sent`), not the one still being typed,
  // so it never flashes "No matches" for a word that hasn't been searched yet.
  const [value, setValue] = useState(initialQuery);
  const [sent, setSent] = useState(initialQuery);
  const [shownSession, setShownSession] = useState(session);
  if (session !== shownSession) {
    setShownSession(session);
    setValue(initialQuery);
    setSent(initialQuery);
  }
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const send = (q: string) => {
    clearTimeout(timer.current);
    setSent(q);
    onQuery(q);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focusSignal) input.current?.select();
  }, [focusSignal]);

  const { total, index, read, pageCount, done } = status;
  const asked = sent.trim() !== "";
  const searching = asked && !done;
  const label = !asked
      ? ""
      : total > 0
        ? `${index || "–"} of ${total}`
        : done
          ? "No matches"
          : `Searching p. ${read} of ${pageCount || "…"}`;

  // screen readers hear the count once it settles, not every page as it is read
  const [announce, setAnnounce] = useState("");
  useEffect(() => {
    if (!asked) return;
    const id = setTimeout(() => setAnnounce(done || total > 0 ? (total ? `Match ${index} of ${total}` : "No matches") : ""), 400);
    return () => clearTimeout(id);
  }, [asked, total, index, done]);

  return (
    <div
      ref={scope}
      id={FIND_BAR_ID}
      role="search"
      aria-label="Find in this PDF"
      className="find-bar absolute top-2 z-10 flex h-10 items-center gap-1 overflow-hidden rounded-pill border border-border-strong bg-surface-3 pl-3 pr-1 shadow-elev-2"
      style={{ left, width, clipPath: allowed ? closed : opened, opacity: allowed ? 1 : 0 }}
    >
      <SearchIcon />
      <input
        ref={input}
        autoFocus
        type="text"
        role="searchbox"
        aria-label="Find in PDF"
        aria-describedby={`${FIND_BAR_ID}-count`}
        placeholder="Find in PDF"
        enterKeyHint="search"
        spellCheck={false}
        autoComplete="off"
        value={value}
        onChange={(e) => {
          const q = e.target.value;
          setValue(q);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => send(q), QUERY_MS);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            // still typing: search what's there now; the first match comes up by itself
            if (sent !== value) send(value);
            else onStep(e.shiftKey ? -1 : 1);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
        className="min-w-0 flex-1 bg-transparent px-2 text-sm text-text outline-none placeholder:text-text-faint"
      />
      <span
        id={`${FIND_BAR_ID}-count`}
        data-index={index}
        data-total={total}
        data-done={done || undefined}
        className="tabular shrink-0 whitespace-nowrap px-1 text-xs text-text-muted"
      >
        {total > 0 ? (
          <>
            {index > 0 ? <RollingNumber value={index} /> : "–"} of <RollingNumber value={total} />
          </>
        ) : (
          label
        )}
      </span>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
      <button type="button" onClick={() => onStep(-1)} disabled={total === 0} aria-label="Previous match (Shift+Enter)" title="Previous — Shift+Enter" className={btn}>
        <Chevron up />
      </button>
      <button type="button" onClick={() => onStep(1)} disabled={total === 0} aria-label="Next match (Enter)" title="Next — Enter" className={btn}>
        <Chevron />
      </button>
      <button type="button" onClick={onClose} aria-label="Close search (Esc)" title="Close — Esc" className={btn}>
        <span aria-hidden className="text-xs">
          ✕
        </span>
      </button>

      {/* pages still being read: a 2 px line along the bottom edge, from real progress only */}
      {searching && pageCount > 0 && (
        <div
          role="progressbar"
          aria-label={`Searching p. ${read} of ${pageCount}`}
          aria-valuemin={0}
          aria-valuemax={pageCount}
          aria-valuenow={read}
          className="absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-pill"
        >
          <motion.div
            className="h-full origin-left bg-accent"
            initial={false}
            animate={{ scaleX: read / pageCount }}
            transition={allowed ? tweens.scan : { duration: 0 }}
          />
        </div>
      )}
    </div>
  );
}

const btn =
  "grid size-8 shrink-0 place-items-center rounded-pill text-text-faint transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40 disabled:hover:bg-transparent";

const svg = { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.4, "aria-hidden": true } as const;

export function SearchIcon() {
  return (
    <svg {...svg} className="shrink-0 text-text-faint">
      <circle cx="7" cy="7" r="4.25" />
      <path d="M10.25 10.25L13.5 13.5" strokeLinecap="round" />
    </svg>
  );
}

function Chevron({ up = false }: { up?: boolean }) {
  return (
    <svg {...svg}>
      <path d={up ? "M4.5 10l3.5-3.5 3.5 3.5" : "M4.5 6l3.5 3.5 3.5-3.5"} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
