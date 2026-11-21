"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StarIcon } from "@/components/shell/icons";
import { getRepositories } from "@/lib/repositories";
import { DotField } from "./dot-field";
import { ExamsSection } from "./exams-section";
import { Hero } from "./hero";
import { PageScrollProvider } from "./page-scroll";
import { StartButton } from "./parts";
import { PdfSection } from "./pdf-section";
import { SkySection } from "./sky-section";
import { WeekSection } from "./week-section";

/**
 * The landing page, "The colour of your sky" (PLAN_V2_MOTION §5). It is painted in the visitor's
 * Auto palette for right now (the same pre-paint theme engine as the app), then tells the story
 * in five short sections. No accounts, no testimonials, no numbers about other people: the
 * semester on show is a labelled sample.
 */
export function Welcome() {
  const hasData = useHasData();
  return (
    // No background of its own: the body's dot lattice (the app's desk) shows through. isolate:
    // the glow canvas and the dial's rings (z -10) paint above that and under the content.
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip text-text">
      <DotField />
      <a
        href="#welcome-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-pill focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:text-accent-fg"
      >
        Skip to content
      </a>
      <header className="mx-auto flex w-full max-w-[1180px] items-center justify-between px-5 py-5 sm:px-8">
        <span className="flex items-baseline gap-1.5 font-display text-[1.6rem] leading-none tracking-tight" style={{ fontWeight: 480 }}>
          Cadence
          <StarIcon width={11} height={11} className="relative -top-2 text-accent" aria-hidden />
        </span>
        <Link
          href={hasData ? "/today" : "/onboarding"}
          className="rounded-pill border border-border-strong px-4 py-2 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          {hasData ? "Open Cadence" : "Start"}
        </Link>
      </header>

      <main id="welcome-main" className="flex flex-col">
        <PageScrollProvider>
          <Hero hasData={hasData} />
          <WeekSection />
          <ExamsSection />
          <PdfSection />
          <SkySection />
          <Close hasData={hasData} />
        </PageScrollProvider>
      </main>

      <footer className="mx-auto w-full max-w-[1180px] px-5 pb-10 pt-6 text-xs text-text-faint sm:px-8">
        Cadence keeps everything in this browser. The semester shown on this page is a sample.
      </footer>
    </div>
  );
}

/** Does this browser already have a semester? Then the buttons open it instead of onboarding. */
function useHasData(): boolean {
  const [has, setHas] = useState(false);
  useEffect(() => {
    let live = true;
    getRepositories()
      .users.current()
      .then((u) => live && setHas(!!u))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return has;
}

function Close({ hasData }: { hasData: boolean }) {
  return (
    <section aria-labelledby="close-title" className="mx-auto flex w-full max-w-[1180px] flex-col items-center gap-6 px-5 py-28 text-center sm:px-8 md:py-40">
      <h2 id="close-title" className="max-w-[16ch] font-display text-[clamp(2.4rem,5.5vw,4.25rem)] leading-[1.02] tracking-[-0.02em]" style={{ fontWeight: 420 }}>
        Everything stays on this device.
      </h2>
      <p className="max-w-[46ch] text-lg text-text-muted">
        No account. Your semester lives in this browser, works offline, and backs up to a single file whenever you ask.
      </p>
      <div className="mt-2">
        <StartButton hasData={hasData} />
      </div>
    </section>
  );
}
