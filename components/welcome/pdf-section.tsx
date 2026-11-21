"use client";

import { motion, useInView } from "motion/react";
import { Fragment, useEffect, useRef, useState } from "react";
import { RollingNumber } from "@/components/motion/rolling-number";
import { SearchIcon } from "@/components/shell/icons";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { DEMO_PAGE } from "@/lib/welcome/demo";
import { Eyebrow } from "./parts";

/** captions on the paper: lighter than the ink, still well over 4.5:1 */
const FAINT_INK = "color-mix(in oklab, var(--paper-ink) 70%, var(--paper))";

/** ms between steps from one match to the next */
const STEP_MS = 650;

// the page split at each match: odd parts are matches; FIRST[i] numbers paragraph i's first one
const PARTS = DEMO_PAGE.paragraphs.map((p) => p.split(/(entropy)/i));
const FIRST = PARTS.map((_, i) => PARTS.slice(0, i).reduce((sum, parts) => sum + (parts.length - 1) / 2, 0) + 1);

/**
 * "Your PDFs." A sample page searched for "entropy": the matches light up, and the current-match
 * ring steps from the first to the third (each time it settles in, 1.15 → 1, once), the count
 * rolling with it. Beside it, a note that links back to the page. Plays once, when in view.
 * Reduced motion: the last step, still.
 */
export function PdfSection() {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.5 });
  const allowed = useMotionAllowed();
  const MATCHES = 3;
  const [step, setStep] = useState(0); // 0 = nothing yet, 1–3 = current match
  useEffect(() => {
    if (!seen || !allowed) return;
    const ids = [1, 2, 3].map((n) => setTimeout(() => setStep(n), 250 + (n - 1) * STEP_MS));
    return () => ids.forEach(clearTimeout);
  }, [seen, allowed]);
  const current = allowed ? step : MATCHES;

  return (
    <section aria-labelledby="pdfs-title" className="mx-auto grid w-full max-w-[1180px] items-center gap-12 px-5 py-28 sm:px-8 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] md:py-36">
      <div ref={ref} className="order-2 flex min-w-0 flex-col gap-3 md:order-1">
        {/* the search bar, as Study Mode draws it */}
        <div aria-hidden className="flex items-center gap-3 rounded-pill border border-border-strong bg-surface-2 px-4 py-2.5 text-sm shadow-elev-2">
          <SearchIcon width={15} height={15} className="shrink-0 text-text-faint" />
          <span className="flex-1 text-text">{DEMO_PAGE.query}</span>
          <span className="tabular inline-flex items-baseline gap-1 text-xs text-text-muted">
            <RollingNumber value={Math.max(1, current)} fixedWidth /> of {DEMO_PAGE.total}
          </span>
        </div>
        <figure
          aria-label={`A sample PDF page, searched for “${DEMO_PAGE.query}”`}
          className="relative rounded-card border border-border px-6 pb-6 pt-7 shadow-elev-3 sm:px-9 sm:pt-9"
          style={{ background: "var(--paper)", color: "var(--paper-ink)" }}
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: FAINT_INK }}>
            {DEMO_PAGE.course}
          </p>
          <div className="mt-4 flex flex-col gap-3 font-display text-[1.05rem] leading-relaxed sm:text-lg">
            {PARTS.map((parts, pi) => (
              <p key={pi}>
                {parts.map((part, k) =>
                  k % 2 === 0 ? (
                    <Fragment key={k}>{part}</Fragment>
                  ) : (
                    <Match key={k} index={FIRST[pi] + (k - 1) / 2} current={current} lit={!allowed || step > 0} allowed={allowed} text={part} />
                  ),
                )}
              </p>
            ))}
          </div>
          <p className="mt-5 text-right font-mono text-[11px]" style={{ color: FAINT_INK }}>
            p. {DEMO_PAGE.page}
          </p>
        </figure>
      </div>

      <div className="order-1 flex flex-col gap-8 md:order-2">
        <div className="flex max-w-md flex-col gap-4">
          <Eyebrow>03 · PDFs and notes</Eyebrow>
          <h2 id="pdfs-title" className="font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-[1.02] tracking-[-0.02em]" style={{ fontWeight: 420 }}>
            Your PDFs.
          </h2>
          <p className="text-lg text-text-muted">Search inside every page, mark what matters, and write notes that jump back to the exact page they came from.</p>
        </div>
        <div className="max-w-md rounded-card border border-border bg-surface-1 p-5 shadow-elev-2">
          <Eyebrow>Notes · Lecture 7</Eyebrow>
          <p className="mt-3 text-base leading-relaxed">
            {DEMO_PAGE.note}{" "}
            <span className="whitespace-nowrap rounded-pill border border-border-strong bg-accent-soft px-2 py-0.5 font-mono text-xs text-accent">↗ p. {DEMO_PAGE.page}</span>
          </p>
        </div>
      </div>
    </section>
  );
}

function Match({ index, current, lit, allowed, text }: { index: number; current: number; lit: boolean; allowed: boolean; text: string }) {
  const isCurrent = index === current;
  return (
    <span className="relative inline-block">
      <motion.span
        aria-hidden
        className="absolute -inset-x-0.5 inset-y-0 rounded-[3px]"
        style={{ background: "color-mix(in oklab, var(--urgency-near) 32%, transparent)" }}
        initial={allowed ? { opacity: 0 } : false}
        animate={{ opacity: lit ? 1 : 0 }}
        transition={{ duration: 0.25, delay: allowed ? (index - 1) * 0.08 : 0 }}
      />
      {isCurrent && (
        <motion.span
          key={index}
          aria-hidden
          className="absolute -inset-x-1 -inset-y-0.5 rounded-[4px] border-2"
          style={{ borderColor: "var(--accent-terracotta)" }}
          initial={allowed ? { opacity: 0, scale: 1.15 } : false}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        />
      )}
      <span className="relative">{text}</span>
    </span>
  );
}
