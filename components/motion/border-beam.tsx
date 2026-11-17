"use client";

import { motion, useInView } from "motion/react";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/**
 * Adapted from Motion UI "border-beam" (Motion+). Themed with Cadence tokens and
 * gated on reduced motion: the beam only runs when the panel is on screen and
 * motion is allowed. Ambient loop, so it belongs in Orient mode only — never in
 * Study Mode.
 */
const RING_MASK = "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)";

function beamGradient(size: number) {
  const tailStart = Math.max(0, 360 - size);
  const mid = tailStart + (360 - tailStart) * 0.65;
  return (
    "conic-gradient(from 0deg at 50% 50%, transparent 0deg, " +
    `transparent ${tailStart}deg, ` +
    `color-mix(in oklab, var(--accent) 55%, transparent) ${mid.toFixed(1)}deg, ` +
    "var(--accent) 360deg)"
  );
}

export function BorderBeam({
  size = 110,
  duration = 7,
  thickness = 2,
  active = true,
  className,
  children,
}: {
  size?: number;
  duration?: number;
  thickness?: number;
  active?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const allowed = useMotionAllowed();
  const enabled = active && allowed;

  return (
    <div className={`relative ${className ?? ""}`}>
      {children}
      <div
        ref={ref}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={
          {
            borderRadius: "var(--radius-card)",
            padding: thickness,
            WebkitMask: RING_MASK,
            WebkitMaskComposite: "xor",
            mask: RING_MASK,
            maskComposite: "exclude",
          } as CSSProperties
        }
      >
        {enabled && (
          <motion.span
            className="absolute inset-[-75%] block"
            style={{ background: beamGradient(size) }}
            initial={{ transform: "rotate(0deg)" }}
            animate={{ transform: inView ? ["rotate(0deg)", "rotate(360deg)"] : "rotate(0deg)" }}
            transition={inView ? { duration, repeat: Infinity, ease: "linear" } : { duration: 0 }}
          />
        )}
      </div>
    </div>
  );
}
