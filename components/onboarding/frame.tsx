"use client";

import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { TIMELINE_LAYOUT_ID } from "@/components/today/timeline-strip";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/** Heading block for a step. Focus moves to the heading on arrival (screen readers hear the new step). */
export function StepFrame({
  title,
  subtitle,
  children,
  focusHeading = true,
  wide = false,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
  focusHeading?: boolean;
  wide?: boolean;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusHeading) ref.current?.focus({ preventScroll: true });
  }, [focusHeading]);
  return (
    <div className={`mx-auto flex w-full flex-col gap-8 px-5 pb-10 pt-6 sm:px-8 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>
      <div className="flex flex-col gap-2">
        <h1 ref={ref} tabIndex={-1} className="font-display text-4xl leading-tight outline-none focus-visible:outline-none sm:text-5xl">
          {title}
        </h1>
        {subtitle && <p className="max-w-xl text-text-muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

/**
 * The horizon: a thin line with hour ticks that draws in on arrival and stays
 * through every step. At the end it becomes Today's timeline (shared layout id).
 */
export function Horizon({ share }: { share: boolean }) {
  const allowed = useMotionAllowed();
  const ticks = [8, 10, 12, 14, 16, 18, 20];
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[12%] hidden px-5 sm:block sm:px-8" aria-hidden>
      <div className="relative mx-auto max-w-6xl">
        <motion.div
          // Only claim the timeline's layout id on the final step: that's the one moment it
          // flies. A hidden, preserved copy of this route must not compete with Today's strip.
          layoutId={share ? TIMELINE_LAYOUT_ID : undefined}
          className="h-px bg-border-strong"
          style={{ borderRadius: 12, originX: 0.5 }}
          initial={allowed ? { scaleX: 0, opacity: 0 } : { opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: allowed ? 0.9 : 0.2, ease: [0.16, 1, 0.3, 1] }}
        />
        {ticks.map((h, i) => (
          <motion.span
            key={h}
            className="absolute top-0 flex flex-col items-center"
            style={{ left: `${(i / (ticks.length - 1)) * 100}%`, translateX: "-50%" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: allowed ? 0.5 + i * 0.06 : 0, duration: 0.3 }}
          >
            <span className="h-2 w-px bg-border-strong" />
            <span className="tabular mt-1.5 text-[10px] text-text-faint">{String(h).padStart(2, "0")}</span>
          </motion.span>
        ))}
      </div>
    </div>
  );
}
