"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { create } from "zustand";

/**
 * Linked highlighting: point at a subject anywhere on Today (its Register row, a deadline,
 * an exam, later a Ribbon block or a Dial arc) and everything that belongs to it lights
 * up while the rest of the subject-coloured page recedes.
 *
 * The store only holds *which* subject. Nothing in React subscribes to it: a single
 * effect on the dashboard root (`useSubjectFocusRoot`) writes the id on the root as
 * `data-subject-focus` and flags every `[data-subject]` element inside as linked or not
 * (`data-linked`), and CSS does the rest. So hovering across a dozen rows never
 * re-renders a component.
 */
export type FocusSource = "dial" | "ribbon" | "register" | "ledger";

type FocusState = {
  subjectId: string | null;
  source: FocusSource | null;
  set: (subjectId: string, source: FocusSource) => void;
  clear: () => void;
};

export const useSubjectFocus = create<FocusState>((set) => ({
  subjectId: null,
  source: null,
  set: (subjectId, source) => set({ subjectId, source }),
  clear: () => set({ subjectId: null, source: null }),
}));

/** Leaving clears after this long, so moving between linked items doesn't flicker. */
export const FOCUS_CLEAR_MS = 80;
/** Pointer hover must rest this long before it counts (so sweeping the mouse doesn't strobe). */
export const FOCUS_INTENT_MS = 140;

let clearTimer: ReturnType<typeof setTimeout> | undefined;

/** Set the focus now, cancelling any pending clear. */
export function focusSubject(subjectId: string, source: FocusSource) {
  clearTimeout(clearTimer);
  useSubjectFocus.getState().set(subjectId, source);
}

/** Clear shortly, unless something else takes focus first. */
export function blurSubject() {
  clearTimeout(clearTimer);
  clearTimer = setTimeout(() => useSubjectFocus.getState().clear(), FOCUS_CLEAR_MS);
}

/** Pure DOM half: mark the root and every subject-tinted element inside it. */
export function applySubjectFocus(root: HTMLElement, subjectId: string | null) {
  if (subjectId === null) {
    delete root.dataset.subjectFocus;
    for (const el of root.querySelectorAll<HTMLElement>("[data-subject]")) delete el.dataset.linked;
    return;
  }
  root.dataset.subjectFocus = subjectId;
  for (const el of root.querySelectorAll<HTMLElement>("[data-subject]")) {
    el.dataset.linked = el.dataset.subject === subjectId ? "true" : "false";
  }
}

/** Attach the DOM half to the dashboard root. Elements added while focused are caught on the next change. */
export function useSubjectFocusRoot(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    applySubjectFocus(root, useSubjectFocus.getState().subjectId);
    const off = useSubjectFocus.subscribe((s) => applySubjectFocus(root, s.subjectId));
    return () => {
      off();
      clearTimeout(clearTimer);
      useSubjectFocus.getState().clear();
      applySubjectFocus(root, null);
    };
  }, [ref]);
}

/**
 * Event props for anything that should write the focus: pointer hover (after a short
 * intent delay, mouse only) and keyboard focus (immediately).
 */
export function useSubjectFocusProps(subjectId: string | undefined, source: FocusSource) {
  const intent = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(intent.current), []);
  const onPointerEnter = useCallback(
    (e: React.PointerEvent) => {
      if (!subjectId || e.pointerType !== "mouse") return;
      clearTimeout(intent.current);
      intent.current = setTimeout(() => focusSubject(subjectId, source), FOCUS_INTENT_MS);
    },
    [subjectId, source],
  );
  const onPointerLeave = useCallback(() => {
    clearTimeout(intent.current);
    if (subjectId) blurSubject();
  }, [subjectId]);
  const onFocus = useCallback(() => {
    if (subjectId) focusSubject(subjectId, source);
  }, [subjectId, source]);
  const onBlur = useCallback(() => {
    if (subjectId) blurSubject();
  }, [subjectId]);
  return { onPointerEnter, onPointerLeave, onFocus, onBlur };
}
