"use client";

import { useRef } from "react";

/**
 * Radix returns focus to a dialog's <Trigger> when it closes. Cadence opens most dialogs from the
 * shell store (⌘K, ?, Quick add, Edit…), so there is no Trigger and focus would be dropped on the
 * page. Spread this on <Dialog.Content>: it remembers what had focus when the dialog opened and
 * puts it back on close (when that element is still on the page).
 */
export function useFocusReturn() {
  const from = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => {
      const a = document.activeElement;
      from.current = a instanceof HTMLElement && a !== document.body ? a : null;
    },
    onCloseAutoFocus: (e: Event) => {
      const target = from.current;
      from.current = null;
      if (target?.isConnected) {
        e.preventDefault();
        target.focus();
      }
    },
  };
}
