"use client";

import { Typewriter } from "motion-plus/react";
import { useEffect, useState } from "react";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/**
 * One line typed out once (Motion+ Typewriter). Used on the landing page only (PLAN_V2_MOTION §2).
 *
 * Rules this wrapper adds:
 * - No layout shift: an invisible copy of the full line holds its space; the typing sits on top.
 * - Finite: the cursor blinks twice when the line is done, then goes (Typewriter's default is
 *   to blink forever, a loop).
 * - Screen readers get the sentence once, as plain text; the typing is aria-hidden.
 * - Reduced motion: the plain sentence, nothing typed.
 */
export function TypeLine({ children, delay = 0, className = "" }: { children: string; delay?: number; className?: string }) {
  const allowed = useMotionAllowed();
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (!allowed) return;
    const id = setTimeout(() => setPlay(true), delay * 1000);
    return () => clearTimeout(id);
  }, [allowed, delay]);

  if (!allowed) return <span className={className}>{children}</span>;
  return (
    <span className={`relative block ${className}`}>
      <span className="sr-only">{children}</span>
      <span aria-hidden className="invisible block">
        {children}
      </span>
      <span aria-hidden className="absolute inset-0">
        <Typewriter play={play} speed="fast" cursorBlinkRepeat={2} cursorStyle={{ background: "var(--accent-terracotta)", width: 2 }}>
          {children}
        </Typewriter>
      </span>
    </span>
  );
}
