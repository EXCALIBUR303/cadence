"use client";

import { AnimateText } from "motion-plus/react";
import type { Variants } from "motion/react";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

const VARIANTS: Variants = {
  hidden: { opacity: 0, y: 8, filter: "blur(4px)" },
  visible: { opacity: 1, y: 0, filter: "blur(0px)" },
};

/**
 * The one way Cadence reveals a line of text word by word (the greeting, a CTA whose
 * label changes). Wraps Motion+ AnimateText, which splits the string into inline-block
 * words/characters and animates them from a variant.
 *
 * Rules this wrapper adds:
 * - Reduced motion, or `play={false}` (onboarding hand-off, a repeat visit), renders the
 *   plain string: no spans, no animation, nothing to shift.
 * - Layout is stable: words are inline-block with real spaces, so the reveal changes only
 *   opacity, a few pixels of y and a blur: never the text's box.
 * - Screen readers get the sentence once: the split copy is aria-hidden and the wrapper
 *   carries the text as its label.
 * - To re-run it when the text changes (CTA label), give the component a `key` of the text.
 */
export function RevealText({
  children,
  by = "word",
  play = true,
  delay = 0,
  stagger = 0.04,
  className,
}: {
  children: string;
  /** Split into words (default) or characters. */
  by?: "word" | "char";
  play?: boolean;
  /** Seconds before the first word starts. */
  delay?: number;
  /** Seconds between neighbouring words. */
  stagger?: number;
  className?: string;
}) {
  const allowed = useMotionAllowed();
  // AnimateText spreads its extra props onto a motion fragment, but its types omit them
  const motionProps = {
    initial: "hidden",
    animate: "visible",
    transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1], delay, staggerChildren: stagger },
  };
  if (!allowed || !play) return <span className={className}>{children}</span>;
  return (
    <span className={className} role="text" aria-label={children}>
      <span aria-hidden>
        <AnimateText type={by} variants={VARIANTS} {...motionProps}>
          {children}
        </AnimateText>
      </span>
    </span>
  );
}
