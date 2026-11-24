"use client";

import { gsapEase, stage } from "@/lib/motion";
import type { TimelineBuild } from "./use-landing-timeline";

/**
 * A concept's tagline as an `h1` whose words GSAP can lift in one by one. The accessible name is
 * the whole tagline (`aria-label`); the per-word spans are hidden from screen readers so it is
 * not read word by word. Pair with `taglineIn`.
 */
export function Tagline({ text, className = "" }: { text: string; className?: string }) {
  const words = text.split(" ");
  return (
    <h1 id="concept-title" className={`type-display-xl relative ${className}`} aria-label={text}>
      {words.map((w, i) => (
        <span key={i} aria-hidden className="inline-block overflow-hidden pb-[0.08em] align-bottom">
          <span data-word data-engine="gsap" className="inline-block">
            {w}
            {i < words.length - 1 ? " " : ""}
          </span>
        </span>
      ))}
    </h1>
  );
}

/** The words rise in, one after another, starting at `at` seconds. Returns when the last has landed. */
export function taglineIn({ tl }: Pick<TimelineBuild, "tl">, at = 0): number {
  tl.fromTo("[data-word]", { yPercent: 70, opacity: 0 }, { yPercent: 0, opacity: 1, duration: stage.phrase, stagger: stage.beat, ease: gsapEase.out }, at);
  return at + stage.phrase + stage.beat * 4;
}
