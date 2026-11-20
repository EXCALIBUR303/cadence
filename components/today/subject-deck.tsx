"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useId } from "react";
import { SubjectGlyph } from "@/components/glyphs";
import { springs } from "@/lib/motion";
import type { DeckSubjectModel } from "@/lib/today/model";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { useTransition } from "@/lib/use-transition";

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

/** Shared-layout id, so an onboarding chip can fly into its card (blueprint §B1 step 8). */
export const subjectLayoutId = (id: string) => `subject-${id}`;

/**
 * The subject deck. Used by Today and by onboarding's assembly frame — identical
 * markup in both, which is what makes the hand-off seamless.
 * `flight` staggers the shared-layout flight of each card (onboarding only).
 */
export function SubjectDeck({ subjects, flight = false }: { subjects: DeckSubject[]; flight?: boolean }) {
  const allowed = useMotionAllowed();
  const headingId = useId(); // hidden copies of a route can coexist in the DOM (Activity)
  return (
    <section className="flex flex-col gap-3" aria-labelledby={headingId}>
      <h2 id={headingId} className="font-mono text-xs uppercase tracking-widest text-text-faint">
        Subjects
      </h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {subjects.map((s, i) => (
          <motion.li
            key={s.id}
            layoutId={subjectLayoutId(s.id)}
            transition={{
              layout: flight && allowed ? { ...springs.gentle, delay: Math.min(i, 8) * 0.05 } : springs.smooth,
            }}
            whileHover={allowed ? { y: -2 } : undefined}
            className="relative min-h-28 overflow-hidden border border-border bg-surface-1"
            style={{ borderRadius: "var(--radius-card)" }}
          >
            <Link
              href="/subjects"
              className="flex h-full min-h-28 flex-col justify-between p-4 outline-offset-[-2px]"
              aria-label={`${s.name}. ${s.line}`}
            >
              <span className="absolute inset-y-0 left-0 w-1" style={{ background: `var(--${s.color})` }} />
              <span
                className="pointer-events-none absolute -left-10 -top-10 size-28 rounded-full opacity-20 blur-2xl"
                style={{ background: `var(--${s.color})` }}
              />
              <motion.span layout="position" className="relative flex items-start justify-between gap-3">
                <span className="text-sm font-medium leading-snug">{s.name}</span>
                <GlyphRing glyph={s.glyph} color={`var(--${s.color})`} coverage={s.coverage} />
              </motion.span>
              <motion.span layout="position" className="relative text-xs text-text-muted">
                {s.line}
              </motion.span>
            </Link>
          </motion.li>
        ))}
        <li>
          <Link
            href="/subjects"
            className="flex h-full min-h-28 items-center justify-center rounded-card border border-dashed border-border-strong text-sm text-text-faint transition-colors hover:bg-surface-1 hover:text-text-muted"
          >
            + Add subject
          </Link>
        </li>
      </ul>
    </section>
  );
}
