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
