"use client";

import { create } from "zustand";
import {
  EMPTY_DRAFT,
  STEPS,
  blockers,
  nextStep,
  prevStep,
  withSeededSubjects,
  type OnboardingDraft,
  type Step,
} from "./draft";

const KEY = "cadence:onboarding";

type State = {
  step: Step;
  /** +1 going forward, -1 going back — drives the slide direction */
  dir: 1 | -1;
  draft: OnboardingDraft;
  /** restore an in-progress draft from this tab's session (survives a refresh) */
  restore: () => void;
  update: (patch: Partial<OnboardingDraft> | ((d: OnboardingDraft) => OnboardingDraft)) => void;
  next: () => void;
  back: () => void;
  goTo: (step: Step) => void;
  reset: () => void;
};

function save(step: Step, draft: OnboardingDraft) {
  try {
    if (step === "assembly") sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify({ step, draft }));
  } catch {
    /* private mode etc.: progress just won't survive a refresh */
  }
}

/** Entering the subjects step (re)builds the seed list if the programme changed. */
const prepare = (step: Step, d: OnboardingDraft) => (step === "subjects" ? withSeededSubjects(d) : d);

export const useOnboarding = create<State>((set, get) => ({
  step: "arrival",
  dir: 1,
  draft: EMPTY_DRAFT,

  restore: () => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { step?: Step; draft?: OnboardingDraft };
      if (saved.draft && saved.step && STEPS.includes(saved.step) && saved.step !== "assembly") {
        set({ step: saved.step, draft: { ...EMPTY_DRAFT, ...saved.draft }, dir: 1 });
      }
    } catch {
      /* corrupt session data: start fresh */
    }
  },

  update: (patch) => {
    const { draft, step } = get();
    const next = typeof patch === "function" ? patch(draft) : { ...draft, ...patch };
    save(step, next);
    set({ draft: next });
  },

  next: () => {
    const { step, draft } = get();
    if (blockers(draft, step).length > 0) return;
    const to = nextStep(step);
    const d = prepare(to, draft);
    save(to, d);
    set({ step: to, draft: d, dir: 1 });
  },

  back: () => {
    const { step, draft } = get();
    const to = prevStep(step);
    save(to, draft);
    set({ step: to, dir: -1 });
  },

  goTo: (to) => {
    const { step, draft } = get();
    const d = prepare(to, draft);
    save(to, d);
    set({ step: to, draft: d, dir: STEPS.indexOf(to) >= STEPS.indexOf(step) ? 1 : -1 });
  },

  reset: () => {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    set({ step: "arrival", dir: 1, draft: EMPTY_DRAFT });
  },
}));
