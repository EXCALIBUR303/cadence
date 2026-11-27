/**
 * Single-key shortcuts (D / W, later G then T/S/C and ?) must never fire while the student
 * is typing: in a field, in the Tiptap notes editor, in a dialog's input, or with a
 * modifier held (that's the browser's or ⌘K's).
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.closest("[contenteditable='true'], [contenteditable=''], .ProseMirror")) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function isPlainKey(e: KeyboardEvent): boolean {
  return !e.metaKey && !e.ctrlKey && !e.altKey && !e.isComposing;
}

/** The two-key "go to" chords: press G, then T / S / C / A / F within this long. */
export const CHORD_MS = 1200;
export const GO_TARGETS = { t: "/today", s: "/subjects", c: "/schedule", a: "/progress", p: "/pulse", f: "/focus" } as const;

export type ChordResult = { armedAt: number | null; go?: (typeof GO_TARGETS)[keyof typeof GO_TARGETS]; help?: true };

/**
 * Pure state machine for the single-key shortcuts that aren't tied to one screen:
 * G then T/S/C/A/P/F goes to Today/Subjects/Schedule/Analytics/Pulse/Focus, ? opens the shortcuts sheet. Any other
 * key (or waiting too long) disarms G, so a stray "g" in the middle of nothing does nothing.
 */
export function nextChord(armedAt: number | null, key: string, now: number): ChordResult {
  const k = key.toLowerCase();
  if (key === "?") return { armedAt: null, help: true };
  if (armedAt !== null && now - armedAt <= CHORD_MS && k in GO_TARGETS) return { armedAt: null, go: GO_TARGETS[k as keyof typeof GO_TARGETS] };
  if (k === "g") return { armedAt: now };
  return { armedAt: null };
}
