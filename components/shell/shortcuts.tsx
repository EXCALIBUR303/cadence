"use client";

import { Kbd } from "@/components/ds/kbd";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { isChromeHidden, useShell } from "@/lib/shell";
import { isPlainKey, isTypingTarget, nextChord } from "@/lib/shortcuts";
import { usePathname } from "next/navigation";
import { useFocusReturn } from "@/lib/use-focus-return";
import { useSurface } from "@/lib/surfaces";

const GROUPS: { title: string; rows: { keys: string[]; then?: boolean; what: string }[] }[] = [
  {
    title: "Anywhere",
    rows: [
      { keys: ["⌘", "K"], what: "Search or jump" },
      { keys: ["G", "T"], then: true, what: "Go to Today" },
      { keys: ["G", "S"], then: true, what: "Go to Subjects" },
      { keys: ["G", "C"], then: true, what: "Go to Schedule" },
      { keys: ["G", "A"], then: true, what: "Go to Analytics" },
      { keys: ["G", "P"], then: true, what: "Go to Pulse (inbox)" },
      { keys: ["G", "F"], then: true, what: "Open focus mode" },
      { keys: ["N"], what: "Quick add (deadline, exam, extra class, PDFs, subject)" },
      { keys: ["?"], what: "Show this sheet" },
    ],
  },
  {
    title: "On Today",
    rows: [
      { keys: ["D"], what: "Timeline: day view" },
      { keys: ["W"], what: "Timeline: week view" },
      { keys: ["←", "→"], what: "Step through exams, or move between classes" },
      { keys: ["Esc"], what: "Close a popover, or fold a subject row" },
    ],
  },
  {
    title: "In Study Mode",
    rows: [
      { keys: ["⌘", "\\"], what: "Split, PDF only, Notes only" },
      { keys: ["⌘", "J"], what: "Notes drawer beside the PDF (in split: hop between PDF and notes)" },
      { keys: ["⌘", "F"], what: "Find in the PDF (Enter next, Shift+Enter previous, Esc closes)" },
      { keys: ["⌘", "G"], what: "Next match while searching (⌘⇧G previous)" },
      { keys: ["⌥", "⌘", "T"], what: "Page thumbnails beside the PDF" },
      { keys: ["⌘", "+"], what: "Zoom in (⌘− zooms out)" },
    ],
  },
];

/**
 * Global single-key shortcuts and their cheat sheet. The keys never fire while typing
 * (fields, the notes editor), with a modifier held, or while a dialog is open; and not
 * on /onboarding, where there is nothing to jump to yet.
 */
export function Shortcuts() {
  const focusReturn = useFocusReturn();
  const surface = useSurface("dialog");
  const router = useRouter();
  const pathname = usePathname();
  const revealed = useShell((s) => s.chromeRevealed);
  const open = useShell((s) => s.shortcutsOpen);
  const setOpen = useShell((s) => s.setShortcutsOpen);
  const armed = useRef<number | null>(null);
  const live = !isChromeHidden(pathname, revealed);

  useEffect(() => {
    if (!live) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Shift" || e.repeat) return;
      if (!(isPlainKey(e) || e.key === "?") || isTypingTarget(e.target)) return;
      // a dialog (palette, quick add, backup…) owns the keyboard while it is open
      if (document.querySelector('[role="dialog"][data-state="open"]') && !useShell.getState().shortcutsOpen) return;
      if ((e.key === "n" || e.key === "N") && !useShell.getState().shortcutsOpen) {
        armed.current = null;
        e.preventDefault();
        useShell.getState().setQuickAddMenuOpen(true);
        return;
      }
      const r = nextChord(armed.current, e.key, Date.now());
      armed.current = r.armedAt;
      if (r.help) {
        e.preventDefault();
        useShell.getState().setShortcutsOpen(!useShell.getState().shortcutsOpen);
      } else if (r.go && !useShell.getState().shortcutsOpen) {
        e.preventDefault();
        router.push(r.go);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [live, router]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" {...surface.scrim}>
                <Dialog.Content asChild forceMount aria-describedby="shortcuts-desc" {...focusReturn}>
                  <motion.div
                    {...surface.panel}
                    style={{ outline: "none" }} /* the dialog frame is focused on open; a ring around the whole sheet is noise */
                    className="w-[min(28rem,calc(100vw-2rem))] surface-l4 rounded-panel border border-border-strong p-6 outline-none"
                    data-top=""
                  >
                    <Dialog.Title className="type-section" style={{ fontWeight: 450 }}>
                      Keyboard shortcuts
                    </Dialog.Title>
                    <Dialog.Description id="shortcuts-desc" className="mt-1 text-sm text-text-muted">
                      Single keys work when you aren&rsquo;t typing in a field.
                    </Dialog.Description>
                    <div className="mt-5 flex flex-col gap-5">
                      {GROUPS.map((g) => (
                        <section key={g.title} aria-label={g.title}>
                          <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-faint">{g.title}</h3>
                          <dl className="mt-2 flex flex-col divide-y divide-border">
                            {g.rows.map((r) => (
                              <div key={r.what} className="flex items-center justify-between gap-4 py-2 text-sm">
                                <dd className="text-text-muted">{r.what}</dd>
                                <dt className="flex shrink-0 items-center gap-1.5">
                                  {r.keys.map((k, i) => (
                                    <span key={k} className="flex items-center gap-1.5">
                                      {i > 0 && <span className="text-xs text-text-faint">{r.then ? "then" : "+"}</span>}
                                      <Kbd>{k}</Kbd>
                                    </span>
                                  ))}
                                </dt>
                              </div>
                            ))}
                          </dl>
                        </section>
                      ))}
                    </div>
                  </motion.div>
                </Dialog.Content>
              </motion.div>
            </Dialog.Overlay>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
