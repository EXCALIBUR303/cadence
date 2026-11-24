"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { buttonClass } from "@/components/ds/button";
import { completionMessage } from "@/lib/focus-session";
import { loadFocusTargets } from "@/lib/focus-targets";
import { useLiveQuery } from "@/lib/repositories/react";
import { useFocusTimer } from "@/lib/study/use-focus-timer";
import { FocusDial } from "./focus-dial";
import { SessionTrack } from "./session-track";

const select =
  "h-10 w-full rounded-chip border border-border-strong bg-surface-1 px-3 text-sm text-text outline-none transition-colors focus-visible:border-accent disabled:bg-surface-0 disabled:text-text-faint";

/**
 * `/focus`: a distraction-free full screen (docs/v3 §6.5). The header and dock are hidden (the
 * shell does that for this route); Esc or Leave returns. The dial, the controls and the session
 * track read the shared timer, so a block started in Study or on Today is already running here.
 * No ambient motion.
 */
export function FocusScreen() {
  const router = useRouter();
  const f = useFocusTimer();
  const targets = useLiveQuery((r) => loadFocusTargets(r), []);
  const phase = f.timer.phase;
  const closed = phase === "break" && f.blocks > 0;

  const leave = () => (window.history.length > 1 ? router.back() : router.push("/today"));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector("[role=dialog]")) return;
      leave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leave only uses the router
  }, []);

  const subject = targets?.subjects.find((s) => s.id === f.target.subjectId);
  const locked = phase === "focus" || phase === "paused";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center gap-8 px-5 py-10" data-focus-screen>
      <div className="flex w-full items-center justify-between">
        <h1 className="type-label">Focus</h1>
        <button type="button" onClick={leave} className="rounded-pill border border-border-strong px-4 py-1.5 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text pointer-coarse:min-h-11">
          Leave <span className="ml-1 text-text-faint" aria-hidden>Esc</span>
        </button>
      </div>

      <FocusDial timer={f.timer} now={f.now} closed={closed} className="w-[min(78vw,24rem)]" />

      <div className="flex min-h-14 flex-col items-center gap-2 text-center" role="status" aria-live="polite" data-focus-message>
        {closed ? <p className="font-display text-xl">{completionMessage(f.blocks)}</p> : phase === "paused" ? <p className="text-text-muted">Paused. Take the time you need.</p> : phase === "focus" ? <p className="text-text-muted">One thing at a time.</p> : <p className="text-text-muted">A 25-minute block, then a 5-minute break.</p>}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {phase === "idle" && <button type="button" onClick={() => f.start()} className={buttonClass({ variant: "primary" })}>Start</button>}
        {phase === "focus" && <button type="button" onClick={f.pause} className={buttonClass({ variant: "quiet" })}>Pause</button>}
        {phase === "paused" && <button type="button" onClick={f.resume} className={buttonClass({ variant: "primary" })}>Resume</button>}
        {phase === "break" && <button type="button" onClick={f.stop} className={buttonClass({ variant: "quiet" })}>Skip break</button>}
        {(phase === "focus" || phase === "paused") && <button type="button" onClick={f.reset} className={buttonClass({ variant: "ghost" })}>Reset</button>}
        {phase === "break" && <button type="button" onClick={() => f.start()} className={buttonClass({ variant: "ghost" })}>Start next block</button>}
      </div>

      <SessionTrack timer={f.timer} />

      <fieldset className="grid w-full gap-3 sm:grid-cols-2" disabled={locked}>
        <legend className="mb-2 text-sm text-text-muted">What are you studying?</legend>
        <label className="flex flex-col gap-1 text-xs text-text-faint">
          Subject
          <select
            className={select}
            value={f.target.subjectId ?? ""}
            onChange={(e) => f.setTarget(e.target.value ? { subjectId: e.target.value } : {})}
          >
            <option value="">Nothing in particular</option>
            {targets?.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-text-faint">
          PDF (optional)
          <select
            className={select}
            disabled={!subject}
            value={f.target.materialId ?? ""}
            onChange={(e) => f.setTarget({ subjectId: f.target.subjectId, ...(e.target.value ? { materialId: e.target.value } : {}) })}
          >
            <option value="">Any</option>
            {subject?.pdfs.map((m) => <option key={m.id} value={m.id}>{m.title.replace(/\.pdf$/i, "")}</option>)}
          </select>
        </label>
      </fieldset>
      <Link href="/today" className="sr-only">Back to Today</Link>
    </main>
  );
}
