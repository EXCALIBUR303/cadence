"use client";

import { ExamsSection } from "@/components/welcome/exams-section";
import { PageScrollProvider } from "@/components/welcome/page-scroll";
import { PdfSection } from "@/components/welcome/pdf-section";
import { SkySection } from "@/components/welcome/sky-section";
import { WeekSection } from "@/components/welcome/week-section";
import { EnterButton } from "./landing-frame";

/**
 * What every concept shows below its hero: the V2 feature sections (a sample week, exams, PDFs,
 * the sky), so the product explanation is the same whichever first screen wins. The sample
 * semester in them is labelled as a sample.
 */
export function LandingSections() {
  return (
    <PageScrollProvider>
      <WeekSection />
      <ExamsSection />
      <PdfSection />
      <SkySection />
      <section aria-labelledby="landing-close" className="mx-auto flex w-full max-w-[1180px] flex-col items-center gap-6 px-5 py-28 text-center sm:px-8 md:py-40">
        <h2 id="landing-close" className="type-display max-w-[16ch]">
          Everything stays on this device.
        </h2>
        <p className="max-w-[46ch] text-lg text-text-muted">
          No account. Your semester lives in this browser, works offline, and backs up to a single file whenever you ask.
        </p>
        <EnterButton size="lg" />
      </section>
    </PageScrollProvider>
  );
}
