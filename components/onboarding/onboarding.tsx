"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TODAY_EXTRAS_KEY } from "@/components/today/today-screen";
import { TodayView } from "@/components/today/today-view";
import { useNow } from "@/lib/clock";
import { blockers } from "@/lib/onboarding/draft";
import { finishOnboarding, type FinishResult } from "@/lib/onboarding/finish";
import { useOnboarding } from "@/lib/onboarding/store";
import { usePrefs } from "@/lib/prefs";
import { getRepositories } from "@/lib/repositories";
import { primeLiveQuery } from "@/lib/repositories/react";
import { useShell } from "@/lib/shell";
import { EMPTY_EXTRAS } from "@/lib/today/extras";
import { buildTodayModel } from "@/lib/today/model";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { useTransition } from "@/lib/use-transition";
import { Horizon } from "./frame";
import { Arrival, NameStep } from "./steps-intro";
import { Breadcrumbs, DisciplineStep, FieldStep, YearStep } from "./steps-programme";
import { SubjectsStep, TimetableStep } from "./steps-subjects";

/** How long the assembly plays before handing over to the real /today route. */
const ASSEMBLY_MS = 1500;

/**
 * Onboarding (blueprint §B1). Steps 1–7 live in a full-screen overlay; step 8, the
 * assembly, renders the real Today composition underneath while the overlay fades:
 * the subject chips fly into their deck cards, the horizon line becomes the timeline
 * and the shell header drops in. Then the route quietly becomes /today, which renders
 * the identical frame from the live database.
 */
export function Onboarding() {
  const { step, dir, draft, restore, next, back, goTo } = useOnboarding();
  const setRevealed = useShell((s) => s.setChromeRevealed);
  const theme = usePrefs((s) => s.theme);
  const reducedMotion = usePrefs((s) => s.reducedMotion);
  const setAccent = usePrefs((s) => s.setAccent);
  const router = useRouter();
  const now = useNow();
  const allowed = useMotionAllowed();
  const slide = useTransition("smooth");

  const [existingName, setExistingName] = useState<string | null | undefined>(undefined);
  const [result, setResult] = useState<FinishResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    restore();
    setRevealed(false);
    let cancelled = false;
    getRepositories()
      .users.current()
      .then((u) => !cancelled && setExistingName(u?.name ?? null))
      .catch(() => !cancelled && setExistingName(null));
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
      setRevealed(false);
    };
  }, [restore, setRevealed]);

  // Next 16 keeps visited routes mounted but hidden (React <Activity>, docs:
  // "preserving-ui-state"). Once the hand-off to /today has happened, clear the
  // finished flow when this route is hidden, so the assembly frame (and its shared
  // layout ids) doesn't linger, and a later visit starts from the arrival screen.
  useLayoutEffect(() => {
    return () => {
      if (useOnboarding.getState().step === "assembly") {
        useOnboarding.getState().reset();
        setResult(null);
        setBusy(false);
      }
    };
  }, []);

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await finishOnboarding(getRepositories(), draft, { now, theme, reducedMotion });
      setAccent(res.accent);
      // Seed the Today caches so the hand-off route renders instantly (no skeleton flash).
      primeLiveQuery(TODAY_EXTRAS_KEY, EMPTY_EXTRAS);
      setResult(res);
      goTo("assembly");
      setRevealed(true);
      timer.current = setTimeout(() => router.replace("/today"), allowed ? ASSEMBLY_MS : 300);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong saving your setup.");
      setBusy(false);
    }
  };

  const model = useMemo(
    () =>
      result
        ? buildTodayModel({
            now,
            subjects: result.subjects,
            exams: result.exams,
            deadlines: [],
            occurrences: [],
            hasTimetable: false,
            extras: EMPTY_EXTRAS,
          })
        : null,
    [result, now],
  );

  const problems = blockers(draft, step);
  const body = (() => {
    switch (step) {
      case "arrival":
        return <Arrival existingName={existingName} />;
      case "name":
        return <NameStep />;
      case "field":
        return <FieldStep />;
      case "discipline":
        return <DisciplineStep />;
      case "year":
        return <YearStep />;
      case "subjects":
        return <SubjectsStep />;
      case "timetable":
        return <TimetableStep />;
      default:
        return null;
    }
  })();

  const showFooter = step !== "arrival" && step !== "assembly" && !(step === "field" && !draft.field);
  const cta = step === "timetable" ? (busy ? "Setting up…" : "Finish setup") : "Continue";

  return (
    <LayoutGroup>
      <AnimatePresence>
        {step !== "assembly" && (
          <motion.div
            key="overlay"
            className="fixed inset-0 z-40 bg-bg"
            exit={{ opacity: 0, transition: { duration: allowed ? 0.35 : 0.15 } }}
          >
            <Horizon share={step === "timetable"} />
            <form
              className="relative flex h-full flex-col"
              aria-label="Set up Cadence"
              onSubmit={(e) => {
                e.preventDefault();
                if (step === "timetable") void finish();
                else next();
              }}
            >
              {/* top bar: Back + docked choices */}
              <div className="flex min-h-16 items-center gap-3 px-5 pt-4 sm:px-8">
                {step !== "arrival" && (
                  <button
                    type="button"
                    onClick={back}
                    className="shrink-0 rounded-pill border border-border px-3.5 py-1.5 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
                  >
                    ← Back
                  </button>
                )}
                <Breadcrumbs step={step} />
              </div>

              {/* step body */}
              <motion.div layoutScroll className="relative flex-1 overflow-y-auto overflow-x-hidden">
                <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                  <motion.div
                    key={step}
                    custom={dir}
                    className="h-full"
                    initial={{ opacity: 0, x: allowed ? dir * 28 : 0 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: allowed ? dir * -20 : 0, transition: { duration: 0.16 } }}
                    transition={slide}
                  >
                    {body}
                  </motion.div>
                </AnimatePresence>
              </motion.div>

              {/* footer */}
              {showFooter && (
                <div className="flex items-center justify-end gap-4 border-t border-border bg-bg/80 px-5 py-4 backdrop-blur-md sm:px-8">
                  {(error || problems[0]) && (
                    <p className="mr-auto text-sm" style={{ color: error ? "var(--danger)" : "var(--text-faint)" }} role={error ? "alert" : undefined}>
                      {error ?? problems[0]}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={problems.length > 0 || busy}
                    className="rounded-pill bg-accent px-6 py-2.5 text-sm font-medium text-accent-fg transition-transform active:scale-[0.97] disabled:opacity-40"
                  >
                    {cta}
                  </button>
                </div>
              )}
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {step === "assembly" && result && model && (
        <TodayView
          name={result.user.name}
          now={now}
          model={model}
          flight
        />
      )}
    </LayoutGroup>
  );
}
