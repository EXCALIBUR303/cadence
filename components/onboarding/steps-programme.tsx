"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { FieldGlyph } from "@/components/glyphs";
import { Segmented } from "@/components/ui/segmented";
import type { FieldId } from "@/lib/db/types";
import { setYear, yearsFor, type Step } from "@/lib/onboarding/draft";
import { useOnboarding } from "@/lib/onboarding/store";
import { CATALOG, getField } from "@/lib/seeds/catalog";
import { springs } from "@/lib/motion";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { StepFrame } from "./frame";

export const fieldLayoutId = (id: FieldId) => `ob-field-${id}`;
export const disciplineLayoutId = (id: string | null) => `ob-disc-${id ?? "broad"}`;

/* ------------------------------------------------------------- step 3: field */

export function FieldStep() {
  const field = useOnboarding((s) => s.draft.field);
  const update = useOnboarding((s) => s.update);
  const next = useOnboarding((s) => s.next);
  const allowed = useMotionAllowed();
  const [active, setActive] = useState<FieldId | null>(null);

  const choose = (id: FieldId) => {
    update((d) => (d.field === id ? d : { ...d, field: id, discipline: null, degree: null }));
    next();
  };

  return (
    <StepFrame title="What do you study?" subtitle="Pick the closest. It sets your starting subjects, words and colour." wide>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CATALOG.map((f, i) => {
          const selected = field === f.id;
          const on = active === f.id || selected;
          return (
            <motion.li
              key={f.id}
              initial={{ opacity: 0, y: allowed ? 12 : 0 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: allowed ? 18 : 0, transition: { duration: 0.18 } }}
              transition={{ ...springs.smooth, delay: allowed ? Math.min(i, 8) * 0.03 : 0 }}
            >
              <motion.button
                type="button"
                layoutId={fieldLayoutId(f.id)}
                onClick={() => choose(f.id)}
                onHoverStart={() => setActive(f.id)}
                onHoverEnd={() => setActive((a) => (a === f.id ? null : a))}
                onFocus={() => setActive(f.id)}
                onBlur={() => setActive((a) => (a === f.id ? null : a))}
                whileHover={allowed ? { y: -2 } : undefined}
                whileTap={allowed ? { scale: 0.98 } : undefined}
                aria-pressed={selected}
                className="group relative flex h-full w-full items-start gap-4 overflow-hidden border bg-surface-1 p-5 text-left transition-colors"
                style={{
                  borderRadius: 18,
                  borderColor: on ? `var(--accent-${f.accent})` : "var(--border)",
                }}
              >
                <span
                  className="pointer-events-none absolute -right-12 -top-12 size-36 rounded-full blur-3xl transition-opacity duration-300"
                  style={{ background: `var(--accent-${f.accent})`, opacity: on ? 0.22 : 0 }}
                />
                <span className="relative shrink-0" style={{ color: `var(--accent-${f.accent})` }}>
                  <FieldGlyph field={f.id} active={on} />
                </span>
                <span className="relative flex flex-col gap-1">
                  <span className="text-base font-medium">{f.label}</span>
                  <span className="text-sm text-text-muted">{f.blurb}</span>
                </span>
              </motion.button>
            </motion.li>
          );
        })}
      </ul>
    </StepFrame>
  );
}

/* -------------------------------------------------------- step 4: discipline */

const chip =
  "rounded-pill border px-4 py-2.5 text-sm transition-colors aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-text";

export function DisciplineStep() {
  const draft = useOnboarding((s) => s.draft);
  const update = useOnboarding((s) => s.update);
  const allowed = useMotionAllowed();
  if (!draft.field) return null;
  const f = getField(draft.field);
  const options: { id: string | null; label: string }[] = [
    ...f.disciplines.map((d) => ({ id: d.id as string | null, label: d.label })),
    { id: null, label: f.disciplines.length ? "Keep it broad" : "General (keep it broad)" },
  ];

  return (
    <StepFrame
      title={f.disciplines.length ? `Which branch of ${f.label}?` : `${f.label} it is.`}
      subtitle={f.disciplines.length ? "Or keep it broad — you can rename subjects in a moment." : "We'll start you with a broad set you can rename."}
    >
      <div role="group" aria-label="Branch" className="flex flex-wrap gap-2">
        {options.map((o, i) => (
          <motion.button
            key={o.id ?? "broad"}
            type="button"
            layoutId={disciplineLayoutId(o.id)}
            aria-pressed={draft.discipline === o.id}
            onClick={() => update({ discipline: o.id })}
            className={`${chip} border-border-strong text-text-muted hover:text-text`}
            style={{ borderRadius: 999 }}
            initial={allowed ? { opacity: 0, y: -14, scale: 0.92 } : { opacity: 0 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            transition={{ ...springs.smooth, delay: allowed ? i * 0.035 : 0 }}
          >
            {o.label}
          </motion.button>
        ))}
      </div>

      {f.degrees.length > 0 && (
        <div className="flex flex-col gap-3">
          <p className="font-mono text-xs uppercase tracking-widest text-text-faint">Degree · optional</p>
          <div role="group" aria-label="Degree" className="flex flex-wrap gap-2">
            {f.degrees.map((deg) => (
              <button
                key={deg}
                type="button"
                aria-pressed={draft.degree === deg}
                onClick={() => update({ degree: draft.degree === deg ? null : deg })}
                className={`${chip} border-border px-3.5 py-1.5 text-text-muted hover:text-text`}
              >
                {deg}
              </button>
            ))}
          </div>
        </div>
      )}
    </StepFrame>
  );
}

/* -------------------------------------------------------------- step 5: year */

export function YearStep() {
  const draft = useOnboarding((s) => s.draft);
  const update = useOnboarding((s) => s.update);
  const years = Array.from({ length: yearsFor(draft) }, (_, i) => i + 1);
  const sems = Array.from({ length: years.length * 2 }, (_, i) => i + 1);

  return (
    <StepFrame title="Where are you in the programme?" subtitle="This picks which subjects we suggest.">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <p className="font-mono text-xs uppercase tracking-widest text-text-faint">Year</p>
          <Segmented label="Year" options={years} value={draft.year} onChange={(y) => update((d) => setYear(d, y))} format={(y) => `Year ${y}`} />
        </div>
        <div className="flex flex-col gap-3">
          <p className="font-mono text-xs uppercase tracking-widest text-text-faint">Semester</p>
          <Segmented label="Semester" options={sems} value={draft.semester} onChange={(s) => update({ semester: s })} format={(s) => `${s}`} />
        </div>
        <div className="flex max-w-md flex-col gap-2">
          <label htmlFor="ob-inst" className="font-mono text-xs uppercase tracking-widest text-text-faint">
            College or university · optional
          </label>
          <input
            id="ob-inst"
            value={draft.institution}
            maxLength={80}
            onChange={(e) => update({ institution: e.target.value })}
            placeholder="e.g. Woxsen University"
            className="rounded-card border border-border bg-surface-1 px-4 py-3 text-sm outline-none placeholder:text-text-faint focus:border-accent focus-visible:outline-none"
          />
        </div>
      </div>
    </StepFrame>
  );
}

/* --------------------------------------------------------------- breadcrumbs */

/**
 * Progress as docked choices, not a step counter (blueprint §B1). Each chip shares a
 * layout id with the tile/chip that was picked, so the choice flies up into place.
 * Clicking a chip jumps back to that decision.
 */
export function Breadcrumbs({ step }: { step: Step }) {
  const draft = useOnboarding((s) => s.draft);
  const goTo = useOnboarding((s) => s.goTo);
  const order: Step[] = ["field", "discipline", "year"];
  const past = (s: Step) => {
    const all: Step[] = ["arrival", "name", "field", "discipline", "year", "subjects", "timetable", "assembly"];
    return all.indexOf(step) > all.indexOf(s);
  };
  if (!draft.field || !past("field")) return null;
  const f = getField(draft.field);
  const disc = draft.discipline ? f.disciplines.find((d) => d.id === draft.discipline)?.label : "Broad";
  const base =
    "flex items-center gap-2 border border-border-strong bg-surface-1 px-3 py-1.5 text-xs text-text-muted transition-colors hover:text-text";

  return (
    <nav aria-label="Your choices" className="flex min-w-0 flex-wrap items-center gap-1.5">
      <motion.button layoutId={fieldLayoutId(f.id)} type="button" onClick={() => goTo(order[0])} className={base} style={{ borderRadius: 999 }} aria-label={`Field: ${f.label}. Change`}>
        <span style={{ color: `var(--accent-${f.accent})` }}>
          <FieldGlyph field={f.id} active={false} size={16} />
        </span>
        {f.label}
      </motion.button>
      {past("discipline") && (
        <motion.button layoutId={disciplineLayoutId(draft.discipline)} type="button" onClick={() => goTo(order[1])} className={base} style={{ borderRadius: 999 }} aria-label={`Branch: ${disc}. Change`}>
          {disc}
        </motion.button>
      )}
      {past("year") && (
        <motion.button
          type="button"
          onClick={() => goTo(order[2])}
          className={base}
          style={{ borderRadius: 999 }}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          aria-label={`Year ${draft.year}, semester ${draft.semester}. Change`}
        >
          <span className="tabular-nums">Year {draft.year} · Sem {draft.semester}</span>
        </motion.button>
      )}
    </nav>
  );
}
