"use client";

import { create } from "zustand";

export const NAV = [
  { href: "/today", label: "Today" },
  { href: "/subjects", label: "Subjects" },
  { href: "/schedule", label: "Schedule" },
  { href: "/progress", label: "Analytics" },
] as const;

/** Is `pathname` inside nav item `href`? ("/subjects/abc/study/xyz" is inside "/subjects"). */
export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

type ShellState = {
  /**
   * The header/bottom bar are hidden on /onboarding (derived from the route, so the
   * first paint is right) until onboarding reveals them during the assembly.
   */
  chromeRevealed: boolean;
  setChromeRevealed: (revealed: boolean) => void;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  togglePalette: () => void;
  /** The quick-add menu itself (the `+` in the top bar); `N` opens it. */
  quickAddMenuOpen: boolean;
  setQuickAddMenuOpen: (open: boolean) => void;
  /** Which quick-add dialog is open (from the header menu or ⌘K). */
  quickAdd: QuickAddKind | null;
  setQuickAdd: (kind: QuickAddKind | null) => void;
  /** The deadline being edited from Today's Ledger (the same dialog the Schedule tab uses). */
  editDeadlineId: string | null;
  setEditDeadline: (id: string | null) => void;
  /** The keyboard shortcuts sheet (`?`). */
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  /** Backup & storage dialog. */
  backupOpen: boolean;
  setBackupOpen: (open: boolean) => void;
};

export type QuickAddKind = "deadline" | "exam" | "extra" | "subject" | "upload";

export const useShell = create<ShellState>((set) => ({
  chromeRevealed: false,
  setChromeRevealed: (chromeRevealed) => set({ chromeRevealed }),
  paletteOpen: false,
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  togglePalette: () => set((s) => ({ paletteOpen: !s.paletteOpen })),
  quickAddMenuOpen: false,
  setQuickAddMenuOpen: (quickAddMenuOpen) => set({ quickAddMenuOpen }),
  quickAdd: null,
  setQuickAdd: (quickAdd) => set({ quickAdd }),
  editDeadlineId: null,
  setEditDeadline: (editDeadlineId) => set({ editDeadlineId }),
  shortcutsOpen: false,
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  backupOpen: false,
  setBackupOpen: (backupOpen) => set({ backupOpen }),
}));

/** Shell chrome is hidden on onboarding until the assembly reveals it, and always in Study Mode and focus mode. */
export function isChromeHidden(pathname: string, revealed: boolean): boolean {
  if (/^\/subjects\/[^/]+\/study\//.test(pathname)) return true;
  if (pathname === "/focus") return true;
  return pathname.startsWith("/onboarding") && !revealed;
}
