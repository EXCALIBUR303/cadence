"use client";

import { useRef } from "react";
import { Backdrop } from "@/components/art/backdrop";
import { gsapEase, stage } from "@/lib/motion";
import { conceptById, type ConceptId } from "../concepts";
import { EnterButton, LandingFrame } from "./landing-frame";
import { LandingSections } from "./landing-sections";
import { useLandingTimeline } from "./use-landing-timeline";

/**
 * The first screen of a concept that has not been built yet. It is honest about that, but it is
 * not a mock-up: the frame, Skip intro, Replay, reduced motion, the Backdrop slot and the Enter
 * hand-off are the real ones, and the tagline arrives on a real GSAP timeline, so the foundation
 * can be tested before any concept's scene exists. Each concept task replaces its stub's hero.
 */
function StubHero({ concept }: { concept: ConceptId }) {
  const c = conceptById(concept);
  const scope = useRef<HTMLElement>(null);

  useLandingTimeline(scope, ({ tl, phone }) => {
    // the tagline's words rise in one after another, then the line under them settles
    tl.from("[data-word]", { yPercent: 70, opacity: 0, duration: stage.phrase, stagger: stage.beat, ease: gsapEase.out });
    tl.from("[data-rest]", { y: phone ? 8 : 14, opacity: 0, duration: stage.phrase, stagger: stage.beat, ease: gsapEase.out }, `>-${stage.phrase * 0.4}`);
    tl.from("[data-rule]", { scaleX: 0, transformOrigin: "left center", duration: stage.scene, ease: gsapEase.inOut }, 0);
  });

  const words = c.tagline.split(" ");
  return (
    <section ref={scope} aria-labelledby="concept-title" className="relative mx-auto flex min-h-[78dvh] w-full max-w-[1180px] flex-col justify-center gap-6 px-5 py-16 sm:px-8">
      <Backdrop slot={concept} />
      <p className="type-label relative" data-engine="gsap" data-rest>
        {c.name} · concept in progress
      </p>
      <h1 id="concept-title" className="type-display-xl relative max-w-[14ch]" aria-label={c.tagline}>
        {words.map((w, i) => (
          <span key={i} aria-hidden className="inline-block overflow-hidden pb-[0.08em] align-bottom">
            <span data-word data-engine="gsap" className="inline-block">
              {w}
              {i < words.length - 1 ? " " : ""}
            </span>
          </span>
        ))}
      </h1>
      <span aria-hidden data-rule data-engine="gsap" className="relative block h-px w-40 bg-border-strong" />
      <p className="relative max-w-[46ch] text-lg text-text-muted" data-engine="gsap" data-rest>
        The shell of this concept is live: the frame, Skip intro, reduced motion and the Enter hand-off all work. The scene itself arrives with {c.task}.
      </p>
      <div className="relative" data-engine="gsap" data-rest>
        <EnterButton size="lg" />
      </div>
    </section>
  );
}

export function ConceptStub({ concept }: { concept: ConceptId }) {
  return (
    <LandingFrame concept={concept}>
      <StubHero concept={concept} />
      <LandingSections />
    </LandingFrame>
  );
}
