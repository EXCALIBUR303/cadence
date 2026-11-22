"use client";

import { Suspense, useEffect } from "react";
import { MotionConfig } from "motion/react";
import { usePrefs } from "@/lib/prefs";
import { RouteMoves } from "@/components/shell/route-view";
import { ThemeClock } from "@/components/shell/theme-clock";
import { backfillPdfText } from "@/lib/materials/page-text";

/**
 * Hydrates prefs, keeps the Auto theme on the sun (`ThemeClock`), and tells Motion how to behave:
 *  - in-app toggle on  -> reducedMotion="always" (transforms off, opacity stays)
 *  - otherwise         -> "user" (honours the OS setting)
 */
const BACKFILL_AFTER_MS = 3000;

export function Providers({ children }: { children: React.ReactNode }) {
  const hydrate = usePrefs((s) => s.hydrate);
  const reduced = usePrefs((s) => s.reducedMotion);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  // ⌘K over PDF text: read the text of PDFs that don't have it yet (added before it existed, or
  // restored from an older backup), once the app has settled after loading
  useEffect(() => {
    const id = setTimeout(() => void backfillPdfText().catch(() => {}), BACKFILL_AFTER_MS);
    return () => clearTimeout(id);
  }, []);

  return (
    <MotionConfig reducedMotion={reduced ? "always" : "user"}>
      <ThemeClock />
      {/* reads the path, which Next 16 wants behind a Suspense boundary */}
      <Suspense fallback={null}>
        <RouteMoves />
      </Suspense>
      {children}
    </MotionConfig>
  );
}
