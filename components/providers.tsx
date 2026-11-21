"use client";

import { useEffect } from "react";
import { MotionConfig } from "motion/react";
import { usePrefs } from "@/lib/prefs";
import { ThemeClock } from "@/components/shell/theme-clock";

/**
 * Hydrates prefs, keeps the Auto theme on the sun (`ThemeClock`), and tells Motion how to behave:
 *  - in-app toggle on  -> reducedMotion="always" (transforms off, opacity stays)
 *  - otherwise         -> "user" (honours the OS setting)
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const hydrate = usePrefs((s) => s.hydrate);
  const reduced = usePrefs((s) => s.reducedMotion);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  return (
    <MotionConfig reducedMotion={reduced ? "always" : "user"}>
      <ThemeClock />
      {children}
    </MotionConfig>
  );
}
