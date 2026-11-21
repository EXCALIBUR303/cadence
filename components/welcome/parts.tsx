"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useMagnetic } from "@/components/motion/use-magnetic";

const MotionLink = motion.create(Link);

/** The one primary action, leaning toward the pointer (Motion+ magnetic pull). */
export function StartButton({ hasData }: { hasData: boolean }) {
  const [ref, style] = useMagnetic<HTMLAnchorElement>();
  return (
    <MotionLink
      ref={ref}
      href={hasData ? "/today" : "/onboarding"}
      style={{ ...style, background: "var(--accent-terracotta)", color: "var(--accent-fg)" }}
      className="inline-flex min-h-12 items-center justify-center whitespace-nowrap rounded-pill px-7 text-base font-medium shadow-elev-2 transition-[filter] hover:brightness-105 active:scale-[0.98]"
    >
      {hasData ? "Open your semester" : "Start your semester"}
    </MotionLink>
  );
}

/** Mono small caps above each section's title. */
export function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-text-faint">{children}</p>;
}

