"use client";

import { differenceInCalendarDays, format } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { ViewTransition, useId, useState } from "react";
import { SubjectGlyph } from "@/components/glyphs";
import { RollingNumber } from "@/components/motion/rolling-number";
import { ArrowIcon } from "@/components/shell/icons";
import { springs, tweens } from "@/lib/motion";
import { studyHref, subjectChipName, subjectHref, subjectTitleName, subjectTransitionName, unitAnchor } from "@/lib/routes";
import { formatClock } from "@/lib/schedule/format";
import { useShell } from "@/lib/shell";
import { useSubjectFocusProps } from "@/lib/today/focus";
import type { DeckSubjectModel } from "@/lib/today/model";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { useTransition } from "@/lib/use-transition";
import { ProgressRule } from "@/components/ds/progress-rule";
import { Contour } from "./contour";

export type DeckSubject = DeckSubjectModel;

/** The subject's glyph inside a ring that fills with the share of materials revised. */
export function GlyphRing({ glyph, color, coverage, size = 40 }: { glyph: string; color: string; coverage: number | null; size?: number }) {
  const t = useTransition(springs.gentle);
  return (
    <span
      className="relative inline-grid shrink-0 place-items-center"
      style={{ color, width: size, height: size }}
      role={coverage === null ? undefined : "img"}
      aria-label={coverage === null ? undefined : `${Math.round(coverage * 100)}% revised`}
    >
      <svg className="absolute inset-0" viewBox="0 0 40 40" aria-hidden>
        <circle cx="20" cy="20" r="17" fill="none" stroke="var(--border-strong)" strokeWidth="2.5" strokeDasharray={coverage === null ? "2 4" : undefined} />
        {coverage !== null && (
          <motion.circle
            cx="20"
            cy="20"
            r="17"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            transform="rotate(-90 20 20)"
            initial={false}
            animate={{ pathLength: coverage }}
            transition={t}
          />
        )}
      </svg>
      <SubjectGlyph id={glyph} width={Math.round(size * 0.45)} height={Math.round(size * 0.45)} />
    </span>
  );
}

/** Shared-layout id, so an onboarding chip can fly into its row (blueprint §B1 step 8). */
export const subjectLayoutId = (id: string) => `subject-${id}`;

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 text-sm">
      <dt className="w-24 shrink-0 font-mono text-[11px] uppercase tracking-[0.14em] text-text-faint">{label}</dt>
      <dd className="min-w-0 text-text-muted">{children}</dd>
    </div>
  );
}

/** One subject: a row that opens its page (morphing into the page header) and unfolds in place. */
function RegisterRow({
  s,
  index,
  now,
  open,
  onOpenChange,
  flight,
  enter,
  readOnly,
}: {
  enter: boolean;
  readOnly: boolean;
  s: DeckSubject;
  index: number;
  now: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flight: boolean;
}) {
  const allowed = useMotionAllowed();
  const settle = useTransition("settle");
  const ink = useTransition(tweens.ink);
  const panelId = useId();
  const focus = useSubjectFocusProps(s.id, "register");
  const color = `var(--${s.color})`;
  const pct = s.coverage === null ? null : Math.round(s.coverage * 100);

  return (
    <motion.li
      layout="position"
      initial={enter ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={enter ? { ...settle, opacity: { duration: 0.35, delay: 0.36 + Math.min(index, 8) * 0.04 }, y: { ...settle, delay: 0.36 + Math.min(index, 8) * 0.04 } } : settle}
      className="group/row relative"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" && !open) onOpenChange(true);
        else if ((e.key === "ArrowLeft" || e.key === "Escape") && open) {
          e.stopPropagation();
          onOpenChange(false);
        }
      }}
    >
      <ViewTransition name={flight ? undefined : subjectTransitionName(s.id)} share="morph" default="none">
        <motion.div
          layoutId={subjectLayoutId(s.id)}
          transition={{ layout: flight && allowed ? { ...springs.gentle, delay: Math.min(index, 8) * 0.05 } : springs.settle }}
          data-subject={s.id}
          style={{ "--tint": color, borderRadius: open ? "var(--radius-card) var(--radius-card) 0 0" : "var(--radius-card)" } as React.CSSProperties}
          className="relative overflow-hidden border border-border bg-surface-1 transition-[background-color,opacity] duration-150 hover:bg-surface-2"
          {...focus}
        >
          <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: color }} aria-hidden />
          <Contour
            id={s.id}
            className="opacity-0 transition-opacity duration-200 group-hover/row:opacity-[0.1] group-focus-within/row:opacity-[0.1]"
          />
          <div className="relative flex items-center gap-3.5 py-3.5 pl-5 pr-2">
            <ViewTransition name={flight ? undefined : subjectChipName(s.id)} share="morph" default="none">
              <GlyphRing glyph={s.glyph} color={color} coverage={s.coverage} size={40} />
            </ViewTransition>
            <Link
              href={subjectHref(s.id)}
              aria-label={`${s.name} ${s.line}`}
              onClick={(e) => {
                // touch has no hover to preview with: the first tap unfolds the row, the second opens the subject
                if (!open && window.matchMedia("(hover: none)").matches) {
                  e.preventDefault();
                  onOpenChange(true);
                }
              }}
              className="min-w-0 flex-1 rounded-chip outline-offset-4 after:absolute after:inset-0 after:content-['']"
            >
              {/* the title is sized to its text (not the row) so it can fly into the page heading */}
              <span className="flex min-w-0">
                <ViewTransition name={flight ? undefined : subjectTitleName(s.id)} share="morph-text" default="none">
                  <span className="min-w-0 truncate font-display text-[1.2rem] leading-tight" style={{ fontWeight: 480 }}>
                    {s.name}
                  </span>
                </ViewTransition>
              </span>{" "}
              <span className="mt-0.5 block truncate text-[13px] text-text-muted">{s.line}</span>
            </Link>
            <span className="tabular shrink-0 text-sm text-text-muted" aria-hidden={pct === null ? true : undefined}>
              {pct === null ? "" : <><RollingNumber value={pct} />%</>}
            </span>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              aria-label={open ? `Collapse ${s.name}` : `Expand ${s.name}`}
              onClick={() => onOpenChange(!open)}
              className="relative z-10 grid size-8 shrink-0 pointer-coarse:size-11 place-items-center rounded-pill text-text-faint transition-colors hover:bg-surface-3 hover:text-text"
            >
              <motion.span animate={{ rotate: open ? 90 : 0 }} transition={settle} className="inline-flex transition-transform group-hover/row:translate-x-0.5">
                <ArrowIcon width={15} height={15} />
              </motion.span>
            </button>
          </div>
          {(s.units.length > 0 || s.exam || s.nextDeadline) && (
            <div className="relative flex flex-col gap-2 pb-3.5 pl-5 pr-4" data-register-meta>
              {s.units.length > 0 && <ProgressRule value={s.coverage ?? 0} ticks={s.units.length} tint={color} label={`${s.name} units revised`} />}
              {(s.exam || s.nextDeadline) && (
                <p className="tabular flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-text-faint">
                  {s.exam && <span>Next: {s.exam.title} · {format(s.exam.at, "EEE d MMM")}</span>}
                  {s.nextDeadline && <span>Due: {s.nextDeadline.title} · {format(s.nextDeadline.at, "EEE d MMM")}</span>}
                </p>
              )}
            </div>
          )}
          {s.units.length === 0 && s.coverage === null && !readOnly && (
            <p className="relative pb-3.5 pl-5 pr-4 text-xs text-text-faint" data-register-empty>
              {/* the line above already says "No materials yet"; this row is only the way out of it */}
              <button type="button" onClick={() => useShell.getState().setQuickAdd("upload")} className="relative z-10 text-accent underline-offset-4 hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">Add the first PDF</button>
            </p>
          )}
          <div className="absolute inset-x-0 bottom-0 h-[2px] bg-border" aria-hidden>
            <motion.div
              className="h-full origin-left"
              style={{ background: color }}
              initial={enter ? { scaleX: 0 } : false}
              animate={{ scaleX: s.coverage ?? 0 }}
              transition={enter ? { ...ink, delay: 0.5 + Math.min(index, 8) * 0.04 } : ink}
            />
          </div>
        </motion.div>
      </ViewTransition>

      {!readOnly && (
        <div className="absolute -top-3 right-3 z-10 hidden items-center gap-1 text-xs group-focus-within/row:flex group-hover/row:flex pointer-coarse:hidden" data-register-actions>
          <Link href={subjectHref(s.id)} className="inline-flex items-center rounded-pill border border-border-strong bg-surface-1 px-2.5 py-1 transition-colors hover:bg-surface-3 pointer-coarse:min-h-11">Open</Link>
          {s.materials?.next && <Link href={studyHref(s.id, s.materials.next.id)} className="inline-flex items-center rounded-pill border border-border-strong bg-surface-1 px-2.5 py-1 transition-colors hover:bg-surface-3 pointer-coarse:min-h-11">Study next</Link>}
          <button type="button" onClick={() => useShell.getState().setQuickAdd("deadline")} className="rounded-pill border border-border-strong bg-surface-1 px-2.5 py-1 transition-colors hover:bg-surface-3">Add deadline</button>
        </div>
      )}

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            role="region"
            aria-label={`${s.name} details`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0, transition: { duration: 0.12 } }}
            transition={settle}
            className="overflow-hidden rounded-b-card border border-t-0 border-border bg-surface-1"
          >
            <div className="flex flex-col gap-4 px-5 pb-4 pt-1">
              {s.units.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label="Units">
                  {s.units.map((u) => (
                    <li key={u.groupId}>
                      <Link
                        href={`${subjectHref(s.id)}#${unitAnchor(u.groupId)}`}
                        className="inline-flex items-center gap-2 rounded-pill border border-border-strong px-2.5 py-1 text-xs transition-colors hover:bg-surface-2 pointer-coarse:min-h-11"
                      >
                        {u.name}
                        <span className="tabular" style={{ color: u.total > 0 && u.revised === u.total ? color : "var(--text-faint)" }}>
                          {u.revised}/{u.total}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <dl className="flex flex-col gap-1.5">
                <Fact label="Next class">
                  {s.nextClass ? (
                    <span className="tabular">
                      {format(s.nextClass.at, "EEE d MMM")} · {formatClock(s.nextClass.at)}
                      {s.nextClass.room ? ` · ${s.nextClass.room}` : ""}
                    </span>
                  ) : (
                    "None this week"
                  )}
                </Fact>
                {s.exam && (
                  <Fact label="Exam">
                    {s.exam.title} · {format(s.exam.at, "EEE d MMM")} · {Math.max(0, differenceInCalendarDays(s.exam.at, now))}d
                  </Fact>
                )}
                {s.lastStudiedAt !== undefined && <Fact label="Studied">{format(s.lastStudiedAt, "EEE d MMM")}</Fact>}
              </dl>
              {s.materials && s.materials.recent.length > 0 && (
                <ul className="flex flex-col gap-1" aria-label="Recent materials">
                  {s.materials.recent.map((m) => (
                    <li key={m.id}>
                      <Link href={studyHref(s.id, m.id)} className="block truncate rounded-chip px-2 py-1 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center">{m.title.replace(/\.pdf$/i, "")}</Link>
                    </li>
                  ))}
                </ul>
              )}
              {s.resume ? (
                <Link
                  href={studyHref(s.id, s.resume.materialId)}
                  className="inline-flex w-fit max-w-full items-center gap-2 rounded-pill border border-border-strong px-3.5 py-1.5 text-sm transition-colors hover:bg-surface-2"
                >
                  <span className="truncate">Resume {s.resume.title.replace(/\.pdf$/i, "")}</span>
                  <span className="tabular shrink-0 text-text-faint">p.{s.resume.page}</span>
                  <ArrowIcon width={13} height={13} className="shrink-0" />
                </Link>
              ) : (
                <Link href={subjectHref(s.id)} className="hit relative w-fit text-sm text-text-muted underline-offset-4 hover:text-text hover:underline">
                  {s.units.length > 0 ? "Open the subject" : "Add PDFs to start revising"}
                </Link>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

const addRow =
  "flex min-h-[76px] w-full items-center justify-center rounded-card border border-dashed border-border-strong text-sm text-text-faint transition-colors hover:bg-surface-1 hover:text-text-muted";

/**
 * The Register: the semester's subjects as ruled rows. Used by Today and by onboarding's
 * assembly frame; the row's shared-layout id is what lets an onboarding chip fly into it.
 * One row open at a time. `flight` (onboarding only) staggers the flight and switches the
 * page-morph off, since nothing is navigating.
 */
export function SubjectDeck({ subjects, now, flight = false, enter = false, readOnly = false }: { subjects: DeckSubject[]; now: number; flight?: boolean; enter?: boolean; readOnly?: boolean }) {
  const headingId = useId(); // hidden copies of a route can coexist in the DOM (Activity)
  const [openId, setOpenId] = useState<string | null>(null);
  const addSubject = () => useShell.getState().setQuickAdd("subject");
  return (
    <section className="flex flex-col gap-4" aria-labelledby={headingId}>
      <h2 id={headingId} className="font-mono text-xs uppercase tracking-widest text-text-faint">
        Subjects
      </h2>
      {subjects.length === 0 ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[76px] rounded-card border border-dashed border-border opacity-60" aria-hidden />
          ))}
          <button type="button" onClick={addSubject} className={addRow}>
            Add your first subject
          </button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {subjects.map((s, i) => (
            <RegisterRow key={s.id} s={s} index={i} now={now} flight={flight} enter={enter} readOnly={readOnly} open={openId === s.id} onOpenChange={(o) => setOpenId(o ? s.id : openId === s.id ? null : openId)} />
          ))}
          {!readOnly && (
            <li>
              <button type="button" onClick={addSubject} className={addRow}>
                + Add subject
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
