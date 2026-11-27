"use client";

import { ViewTransition, useRef, useState } from "react";

/**
 * Click-to-edit text. Enter or blur saves, Esc cancels. Empty input is rejected
 * (the old value stays) so a name can never be blanked by accident. Enter/Esc act
 * directly rather than going through blur, so they work even if focus was lost.
 */
export function EditableText({
  value,
  onSave,
  label,
  className = "",
  inputClassName = "",
  maxLength = 80,
  clamp = false,
  transitionName,
}: {
  value: string;
  onSave: (next: string) => void;
  /** accessible name, e.g. "Subject name" */
  label: string;
  className?: string;
  inputClassName?: string;
  maxLength?: number;
  /** show up to two lines instead of one truncated line */
  clamp?: boolean;
  /** a view-transition name for the text, so a matching title elsewhere morphs into it */
  transitionName?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const settled = useRef(true);

  const finish = (save: boolean) => {
    if (settled.current) return; // Enter then blur must not save twice
    settled.current = true;
    const next = draft.trim();
    if (save && next && next !== value) onSave(next);
    setEditing(false);
  };

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          settled.current = false;
          setDraft(value);
          setEditing(true);
        }}
        aria-label={`${label}: ${value}. Edit`}
        className={`group/edit inline-flex max-w-full items-start gap-2 rounded-chip text-left pointer-coarse:min-h-11 pointer-coarse:items-center ${className}`}
      >
        {transitionName ? (
          // a shared element: the same title on a card or Today row flies into this one
          <ViewTransition name={transitionName} share="morph-text" default="none">
            <span className={clamp ? "line-clamp-2 break-words" : "truncate"}>{value}</span>
          </ViewTransition>
        ) : (
          <span className={clamp ? "line-clamp-2 break-words" : "truncate"}>{value}</span>
        )}
        <span className="shrink-0 text-xs text-text-faint opacity-0 transition-opacity group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100" aria-hidden>
          ✎
        </span>
      </button>
    );
  }
  return (
    <input
      autoFocus
      aria-label={label}
      value={draft}
      maxLength={maxLength}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(true);
        if (e.key === "Escape") finish(false);
      }}
      className={`w-full rounded-chip border border-accent bg-surface-1 px-2 py-0.5 outline-none focus-visible:outline-none ${className} ${inputClassName}`}
    />
  );
}
