"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { useTransition } from "@/lib/use-transition";
import { useFocusReturn } from "@/lib/use-focus-return";

export const inputCls =
  "h-10 w-full rounded-chip border border-border bg-surface-1 px-3 text-sm text-text outline-none transition-colors placeholder:text-text-faint hover:border-border-strong focus:border-accent aria-[invalid=true]:border-urgency-now";
export const primaryBtn =
  "rounded-pill bg-accent px-5 py-2 text-sm font-medium text-accent-fg transition-transform active:scale-[0.97] disabled:opacity-50";
export const ghostBtn =
  "rounded-pill border border-border-strong px-4 py-2 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text active:scale-[0.97]";
export const dangerBtn =
  "rounded-pill px-4 py-2 text-sm text-urgency-now transition-colors hover:bg-surface-2 active:scale-[0.97]";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className = "",
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="font-mono text-xs uppercase tracking-widest text-text-faint">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-urgency-now">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-text-faint">{hint}</p>
      ) : null}
    </div>
  );
}

/**
 * Modal form (Radix Dialog: focus trap, Esc, aria for free). Enter submits from any
 * input; the primary button says what it does ("Add exam", "Save changes").
 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  onSubmit,
  onDelete,
  deleteLabel = "Delete",
  error,
  busy,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  submitLabel: string;
  onSubmit: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
  error?: string | null;
  busy?: boolean;
  children: React.ReactNode;
}) {
  const enter = useTransition("smooth");
  const focusReturn = useFocusReturn();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 grid place-items-end bg-black/55 backdrop-blur-sm sm:place-items-center sm:p-4"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.12 } }}
                transition={{ duration: 0.2 }}
              >
                <Dialog.Content asChild forceMount aria-describedby={description ? "form-desc" : undefined} {...focusReturn}>
                  <motion.form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onSubmit();
                    }}
                    className="flex max-h-[92dvh] w-full max-w-lg flex-col gap-5 overflow-y-auto rounded-t-panel border border-border-strong bg-surface-2 p-6 shadow-elev-3 sm:rounded-panel"
                    initial={{ opacity: 0, y: 16, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, transition: { duration: 0.14 } }}
                    transition={enter}
                  >
                    <div>
                      <Dialog.Title className="font-display text-3xl leading-tight">{title}</Dialog.Title>
                      {description && (
                        <Dialog.Description id="form-desc" className="mt-1 text-sm text-text-muted">
                          {description}
                        </Dialog.Description>
                      )}
                    </div>
                    <div className="flex flex-col gap-4">{children}</div>
                    {error && (
                      <p role="alert" className="rounded-chip border border-urgency-now/40 px-3 py-2 text-sm text-urgency-now">
                        {error}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="submit" disabled={busy} className={primaryBtn}>
                        {submitLabel}
                      </button>
                      <Dialog.Close asChild>
                        <button type="button" className={ghostBtn}>
                          Cancel
                        </button>
                      </Dialog.Close>
                      {onDelete && (
                        <button type="button" onClick={onDelete} className={`${dangerBtn} ml-auto`}>
                          {deleteLabel}
                        </button>
                      )}
                    </div>
                  </motion.form>
                </Dialog.Content>
              </motion.div>
            </Dialog.Overlay>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/** Subject picker as a native select (fast, accessible, works on phones). */
export function SubjectSelect({
  id,
  value,
  onChange,
  subjects,
  allowNone,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  subjects: Array<{ id: string; name: string }>;
  allowNone?: boolean;
}) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
      {allowNone && <option value="">No subject</option>}
      {subjects.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </select>
  );
}
