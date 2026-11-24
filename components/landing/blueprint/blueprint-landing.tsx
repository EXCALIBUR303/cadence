"use client";

import { useRef } from "react";
import { Backdrop } from "@/components/art/backdrop";
import { gsapEase, stage } from "@/lib/motion";
import { useMediaQuery } from "@/lib/use-media-query";
import { conceptById } from "../concepts";
import { EnterButton, LandingFrame } from "../shared/landing-frame";
import { LandingSections } from "../shared/landing-sections";
import { Tagline, taglineIn } from "../shared/tagline";
import { useLandingTimeline } from "../shared/use-landing-timeline";
import { BlueprintSheet, sheetIn } from "./blueprint-sheet";
import { SHEETS } from "./sheet-config";

/**
 * The Blueprint's first screen (docs/v3/ARCHITECTURE.md §5.3): the tagline, then a sheet of
 * drafting paper that draws the dashboard's own layout and turns it into a live preview of Today
 * with labelled sample data. One master timeline: the tagline at 0, the sheet from 0, and Enter
 * once the sheet has finished (about 4.2 s). Phones get the vertical sheet.
 */
function BlueprintHero({ phone }: { phone: boolean }) {
  const scope = useRef<HTMLElement>(null);
  const config = phone ? SHEETS.phone : SHEETS.desktop;
  const c = conceptById("blueprint");

  useLandingTimeline(scope, (b) => {
    taglineIn(b, 0);
    const end = sheetIn(b, 0);
    b.tl.fromTo("[data-bp-cta]", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: stage.phrase, ease: gsapEase.out }, end - 0.4);
  });

  return (
    <section ref={scope} aria-labelledby="concept-title" className="relative mx-auto flex w-full max-w-[1180px] flex-col gap-8 px-5 pb-16 pt-6 sm:px-8 md:pt-10">
      <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <Backdrop slot="blueprint" className="hidden md:block" />
        <div className="relative flex flex-col gap-3">
          <p className="type-label">{c.name}</p>
          <Tagline text={c.tagline} className="max-w-[16ch]" />
        </div>
        <div data-bp-cta data-bp-hide data-engine="gsap" className="relative flex flex-wrap items-center gap-x-6 gap-y-3 md:pb-3">
          <EnterButton size="lg" />
          <a href="#week" className="py-2 text-sm text-text-muted underline-offset-4 transition-colors hover:text-text hover:underline">
            How it works ↓
          </a>
        </div>
      </div>
      <BlueprintSheet config={config} />
    </section>
  );
}

export function BlueprintLanding() {
  const phone = useMediaQuery("(max-width: 767px)");
  return (
    <LandingFrame concept="blueprint">
      {/* a key per sheet: the timeline is rebuilt for the layout it draws */}
      <BlueprintHero key={phone ? "phone" : "desktop"} phone={phone} />
      <LandingSections />
    </LandingFrame>
  );
}
