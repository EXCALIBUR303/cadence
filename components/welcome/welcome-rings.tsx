"use client";

import { motion, useTransform } from "motion/react";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { usePageScroll } from "./page-scroll";

/**
 * The landing page's rings behind the dial (PLAN_V2_MOTION §6): a ticked inner ring and a thin
 * outer one, turning slowly in opposite directions as the page scrolls. Scroll drives them, never
 * time, so they are still whenever the page is. Transform only. Still under reduced motion.
 */
export function WelcomeRings() {
  const allowed = useMotionAllowed();
  const scrollY = usePageScroll();
  const turn = useTransform(scrollY, [0, 2400], [0, 40], { clamp: false });
  const back = useTransform(turn, (r) => -r * 0.6);
  const ring = "pointer-events-none absolute left-1/2 top-1/2 aspect-square max-w-none -translate-x-1/2 -translate-y-1/2";
  return (
    <div aria-hidden data-welcome-rings className="absolute inset-0 -z-10">
      <motion.svg viewBox="0 0 200 200" fill="none" className={`${ring} w-[128%]`} style={allowed ? { rotate: turn } : undefined}>
        {/* 72 ticks, one every 5°: they make the turn visible */}
        <circle cx="100" cy="100" r="98" stroke="var(--ring)" strokeWidth="5" pathLength={360} strokeDasharray="0.35 4.65" />
        <circle cx="100" cy="100" r="99.5" stroke="var(--ring)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </motion.svg>
      <motion.svg viewBox="0 0 200 200" fill="none" className={`${ring} w-[178%]`} style={allowed ? { rotate: back } : undefined}>
        <circle cx="100" cy="100" r="99" stroke="var(--ring)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {/* four longer marks at the quarters */}
        <circle cx="100" cy="100" r="97" stroke="var(--ring)" strokeWidth="4" pathLength={360} strokeDasharray="0.6 89.4" />
      </motion.svg>
    </div>
  );
}
