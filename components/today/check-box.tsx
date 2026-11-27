"use client";

import { motion } from "motion/react";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/** The tick draws for this long. */
const TICK_S = 0.22;

/** A checkbox whose tick is drawn on, stroke by stroke. */
export function CheckBox({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  const allowed = useMotionAllowed();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={onClick}
      className="group grid size-5 shrink-0 place-items-center pointer-coarse:-m-3 pointer-coarse:size-11"
    >
      {/* the drawn box stays 20 px; on touch the button around it is 44 (pulled back by its margin, so rows keep their height) */}
      <span
        className={`grid size-5 place-items-center rounded-chip border transition-colors ${
          done ? "border-transparent bg-accent text-accent-fg" : "border-border-strong group-hover:border-accent"
        }`}
      >
        <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <motion.path
            d="m5 12.5 4.5 4.5L19 7.5"
            initial={false}
            animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }}
            transition={allowed ? { duration: TICK_S, ease: "easeOut" } : { duration: 0 }}
          />
        </svg>
      </span>
    </button>
  );
}
