"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { ViewTransition } from "react";
import { BRAND_MARK } from "@/lib/routes";
import { useOnboarding } from "@/lib/onboarding/store";
import { MAX_NAME } from "@/lib/onboarding/draft";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { StepFrame } from "./frame";

const primary =
  "rounded-pill bg-accent px-6 py-3 text-sm font-medium text-accent-fg transition-transform active:scale-[0.97] disabled:opacity-40";
const ghost =
  "rounded-pill border border-border-strong px-5 py-3 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text";

/** Step 1. The Begin button is a submit, so Enter works immediately — animation never blocks. */
export function Arrival({ existingName }: { existingName: string | null | undefined }) {
  const allowed = useMotionAllowed();
  const d = (s: number) => (allowed ? s : 0);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 px-6 pb-[18vh] text-center">
      {/* the landing page's dial flies into this wordmark on "Start your semester" (BRAND_MARK) */}
      <ViewTransition name={BRAND_MARK} share="brand" default="none">
        <motion.p
          className="font-display text-6xl sm:text-7xl"
          initial={{ opacity: 0, y: allowed ? 12 : 0 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: d(0.3), duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        >
          Cadence
        </motion.p>
      </ViewTransition>
      <motion.h1
        tabIndex={-1}
        className="text-lg text-text-muted outline-none focus-visible:outline-none"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: d(0.6), duration: 0.5 }}
      >
        {existingName ? `Welcome back, ${existingName}.` : "Let's set up your semester."}
      </motion.h1>
      <motion.div
        className="flex flex-col items-center gap-3"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: d(0.9), duration: 0.4 }}
      >
        {existingName ? (
          <>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/today" className={primary}>
                Go to Today
              </Link>
              <button type="submit" className={ghost}>
                Set up a new semester
              </button>
            </div>
            <p className="max-w-sm text-xs text-text-faint">
              A new setup replaces the semester saved in this browser.
            </p>
          </>
        ) : (
          <button type="submit" className={primary} autoFocus>
            Begin
          </button>
        )}
      </motion.div>
    </div>
  );
}

/** Step 2. */
export function NameStep() {
  const name = useOnboarding((s) => s.draft.name);
  const update = useOnboarding((s) => s.update);
  return (
    <StepFrame title="What should we call you?" subtitle="Just a first name is fine." focusHeading={false}>
      <div className="flex flex-col gap-3">
        <label htmlFor="ob-name" className="sr-only">
          Your name
        </label>
        <input
          id="ob-name"
          autoFocus
          autoComplete="given-name"
          maxLength={MAX_NAME}
          value={name}
          onChange={(e) => update({ name: e.target.value })}
          placeholder="Your name"
          className="w-full border-b border-border-strong bg-transparent pb-3 font-display text-5xl outline-none transition-colors placeholder:text-text-faint focus:border-accent focus-visible:outline-none sm:text-6xl"
        />
        <p className="text-xs text-text-faint">Everything you enter stays in this browser.</p>
      </div>
    </StepFrame>
  );
}
