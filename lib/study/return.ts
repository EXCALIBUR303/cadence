"use client";

import { create } from "zustand";

/**
 * Which material card to land on when leaving Study Mode ("exit returns to the same
 * material card", blueprint Step 7). The card reads and clears it when it shows.
 */
export const useStudyReturn = create<{ materialId: string | null; set: (id: string | null) => void }>((set) => ({
  materialId: null,
  set: (materialId) => set({ materialId }),
}));

/** Opening Study Mode at a given page, from somewhere else (a cross-PDF anchor on the subject notes page). */
export interface StudyEntry {
  materialId: string;
  page: number;
  y?: number;
  /** where "Back" goes instead of the subject page */
  from?: string;
  /** a ⌘K hit inside the PDF: open ⌘F with this, so the match on `page` is the one shown */
  find?: string;
  /** the PDF's title, when the caller knows it: the loading screen shows it where it will be */
  title?: string;
}

/**
 * A one-shot hand-off: the caller sets it just before navigating, and Study Mode takes it
 * when it shows. A store rather than a query string because Next keeps a visited Study route
 * alive (hidden), and the hidden instance must still react when it is shown again.
 */
export const useStudyEntry = create<{
  entry: StudyEntry | null;
  /** the last entry taken, and when: React's dev double-run of effects takes twice in a row */
  taken: { entry: StudyEntry; at: number } | null;
  open: (entry: StudyEntry) => void;
  /** the pending entry for this material, removed from the store */
  take: (materialId: string) => StudyEntry | null;
}>((set, get) => ({
  entry: null,
  taken: null,
  open: (entry) => set({ entry, taken: null }),
  take: (materialId) => {
    const { entry: e, taken } = get();
    if (e && e.materialId === materialId) {
      set({ entry: null, taken: { entry: e, at: Date.now() } });
      return e;
    }
    // the same mount asking again straight away (Strict Mode) gets the same answer
    if (taken && taken.entry.materialId === materialId && Date.now() - taken.at < 500) return taken.entry;
    return null;
  },
}));
