"use client";

import { animate, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RollingNumber } from "@/components/motion/rolling-number";
import { springs, tweens } from "@/lib/motion";
import { OcrError, readPhoto, type OcrProgress, type OcrResult } from "@/lib/schedule/ocr";
import { applyHomography, rectQuad, solveHomography, type Homography } from "@/lib/schedule/homography";
import { MIN_CONFIDENCE, readPhotoWords, type PhotoGrid, type PhotoReading } from "@/lib/schedule/photo-read";
import type { ReviewRow } from "@/lib/schedule/review";
import { cornersPx, type TraceTransform } from "@/lib/schedule/trace";
import type { ScheduleData } from "@/lib/schedule/use-schedule-data";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { ghostBtn } from "./form-ui";
import { plural, ReviewFooter, useReviewCommit } from "./review-commit";
import { ReviewTable } from "./review-table";

type Phase =
  | { kind: "reading"; stage: OcrProgress["stage"]; progress: number }
  | { kind: "found"; ocr: OcrResult; reading: PhotoReading; toPlane: Homography }
  | { kind: "review"; rows: ReviewRow[]; leftOut: number }
  | { kind: "empty"; words: number }
  | { kind: "error"; message: string };

type Flyer = { key: number; rect: DOMRect; rowId: string | null };

/** How long the word boxes take to draw before they fly into the table. */
const DRAW_MS = 650;

/**
 * "Read the photo" (PLAN_V2 §3.7, PLAN_V2_MOTION §4, the stage 11 signature moment). The aligned
 * photo is read on this device; the words that land in a grid cell become suggestions in the
 * same review table the calendar import uses, and nothing is written until the student confirms.
 *
 *   1. a soft scan line sweeps the photo, placed by the OCR's real progress ("Reading… 64%");
 *   2. each word found draws a box on the photo (it sits on the photo's plane, so it follows the
 *      perspective);
 *   3. the boxes fly into their rows as the rows cascade in (FLIP: fixed copies at the boxes'
 *      places travel to the rows);
 *   4. a missing language file shakes the button (the week editor's) and says so.
 */
export function PhotoReader({
  data,
  photoUrl,
  aspect,
  transform,
  gridWidth,
  grid,
  planeEl,
  onClose,
  onFly,
  onDone,
  onLanguageMissing,
}: {
  data: ScheduleData;
  photoUrl: string;
  /** the photo's height / width */
  aspect: number;
  transform: TraceTransform;
  gridWidth: number;
  grid: PhotoGrid;
  /** the photo's plane in the trace layer (null while it isn't drawn) */
  planeEl: HTMLDivElement | null;
  onClose: () => void;
  onFly: (ids: string[]) => void;
  onDone: (message: string) => void;
  onLanguageMissing: () => void;
}) {
  const allowed = useMotionAllowed();
  const [run, setRun] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: "reading", stage: "loading", progress: 0 });
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const commit = useReviewCommit({ data, onClose, onFly, onDone });

  // what the reading maps onto, as of when it finishes (the student may nudge the photo meanwhile)
  const latest = useRef({ data, transform, gridWidth, aspect, grid, onLanguageMissing });
  useEffect(() => {
    latest.current = { data, transform, gridWidth, aspect, grid, onLanguageMissing };
  });

  // ---- read
  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        const at = latest.current;
        const corners = cornersPx(at.transform, at.gridWidth);
        const place = { corners, grid: { width: at.grid.width, height: at.grid.height, cols: at.grid.days.length, rowH: at.grid.rowH } };
        const ocr = await readPhoto(photoUrl, place, (p) => !abort.signal.aborted && setPhase({ kind: "reading", stage: p.stage, progress: p.progress }), abort.signal);
        if (abort.signal.aborted) return;
        const l = latest.current;
        const reading = readPhotoWords(ocr.words, {
          grid: l.grid,
          shades: ocr.shades,
          subjects: l.data.subjects,
          slots: l.data.slots,
          makeId: () => crypto.randomUUID(),
        });
        if (reading.rows.length === 0) setPhase({ kind: "empty", words: ocr.words.length });
        else {
          // grid px → the photo's plane (where the boxes are drawn), as the photo was aligned when read
          const toPlane = solveHomography(corners, rectQuad(at.gridWidth, at.gridWidth * at.aspect));
          if (toPlane) setPhase({ kind: "found", ocr, reading, toPlane });
          else setPhase({ kind: "review", rows: reading.rows, leftOut: 0 });
        }
      } catch (e) {
        if (abort.signal.aborted) return;
        const err = e instanceof OcrError ? e : new OcrError("Couldn’t read the photo.", "failed");
        if (err.kind === "cancelled") return;
        if (err.kind === "language-missing") latest.current.onLanguageMissing();
        setPhase({ kind: "error", message: err.message });
      }
    })();
    return () => abort.abort();
  }, [photoUrl, run]);

  // ---- the boxes draw, then hand over to the table (with reduced motion: straight to the table)
  useEffect(() => {
    if (phase.kind !== "found") return;
    const toReview = () => {
      const boxes = planeEl ? [...planeEl.querySelectorAll<SVGPathElement>("[data-word-box]")] : [];
      const next: Flyer[] = allowed ? boxes.slice(0, 80).map((b, key) => ({ key, rect: b.getBoundingClientRect(), rowId: b.dataset.row || null })) : [];
      const leftOut = phase.reading.words.filter((w) => w.rowId === null && phase.ocr.words[w.index].confidence >= MIN_CONFIDENCE).length;
      setFlyers(next);
      setPhase({ kind: "review", rows: phase.reading.rows, leftOut });
    };
    const t = window.setTimeout(toReview, allowed ? DRAW_MS : 0);
    return () => window.clearTimeout(t);
  }, [phase, planeEl, allowed]);

  const status =
    phase.kind === "reading"
      ? phase.stage === "loading"
        ? "Loading the reader…"
        : null
      : phase.kind === "found"
        ? `Found ${plural(phase.ocr.words.length, "word", "words")}`
        : null;

  return (
    <section id="photo-read" aria-label="Read the photo" className="flex flex-col gap-4 rounded-card border border-border bg-surface-1 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-text-faint">Read the photo</p>
          <p className="mt-1 max-w-prose text-sm text-text-muted">
            The photo is read on this device. The words in each cell of the grid become a suggested class: check them, and nothing is added until you confirm.
          </p>
        </div>
        <button type="button" aria-label="Close photo reading" onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-pill text-text-faint hover:bg-surface-2 hover:text-text">
          <span aria-hidden>✕</span>
        </button>
      </div>

      {(phase.kind === "reading" || phase.kind === "found") && (
        <div className="flex flex-wrap items-center gap-3" aria-busy="true">
          <p className="text-sm" role="status" data-reading-progress={phase.kind === "reading" ? Math.round(phase.progress * 100) : 100}>
            {status ?? (
              <>
                Reading… <RollingNumber value={Math.round((phase.kind === "reading" ? phase.progress : 1) * 100)} fixedWidth={false} />%
              </>
            )}
          </p>
          <div aria-hidden className="h-1 min-w-24 flex-1 overflow-hidden rounded-pill bg-surface-2">
            <motion.div
              className="h-full origin-left rounded-pill bg-accent"
              initial={false}
              animate={{ scaleX: phase.kind === "reading" ? phase.progress : 1 }}
              transition={allowed ? tweens.scan : { duration: 0 }}
            />
          </div>
          {phase.kind === "reading" && (
            <button type="button" className={`${ghostBtn} !py-1.5`} onClick={onClose}>
              Stop
            </button>
          )}
        </div>
      )}

      {phase.kind === "error" && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-urgency-now">
            {phase.message}
          </p>
          <button type="button" className={`${ghostBtn} !py-1.5`} onClick={() => setRestart(setRun, setPhase)}>
            Try again
          </button>
        </div>
      )}

      {phase.kind === "empty" && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className="max-w-prose text-sm text-text-muted">
            {phase.words === 0
              ? "No words could be read off the photo. A sharper, brighter photo taken straight on reads best."
              : "No classes could be read off the photo. Align it first (Align photo) so its day columns and hours sit on the grid’s, then read it again."}
          </p>
          <button type="button" className={`${ghostBtn} !py-1.5`} onClick={() => setRestart(setRun, setPhase)}>
            Try again
          </button>
        </div>
      )}

      {phase.kind === "review" && (
        <>
          <p className="text-sm" role="status">
            Read <span className="font-medium">{plural(phase.rows.length, "class", "classes")}</span> off the photo
            {phase.leftOut ? <span className="text-text-muted"> · {plural(phase.leftOut, "word", "words")} outside the grid’s cells left out (times, days, titles)</span> : null}
          </p>
          {commit.error && (
            <p role="alert" className="text-sm text-urgency-now">
              {commit.error}
            </p>
          )}
          <ReviewTable rows={phase.rows} onChange={(rows) => setPhase({ ...phase, rows })} subjects={data.subjects} slots={data.slots} naming={commit.naming} />
          <ReviewFooter rows={phase.rows} slots={data.slots} busy={commit.busy} onCancel={onClose} onConfirm={() => void commit.confirm(phase.rows, "the photo")} />
        </>
      )}

      {planeEl && createPortal(<PlaneOverlay phase={phase} allowed={allowed} W={gridWidth} H={gridWidth * aspect} />, planeEl)}
      {flyers.length > 0 && createPortal(<Flyers flyers={flyers} onDone={() => setFlyers([])} />, document.body)}
    </section>
  );
}

function setRestart(setRun: (f: (n: number) => number) => void, setPhase: (p: Phase) => void) {
  setPhase({ kind: "reading", stage: "loading", progress: 0 });
  setRun((n) => n + 1);
}

/** On the photo itself: the scan line while reading, then a box round every word found. */
function PlaneOverlay({ phase, allowed, W, H }: { phase: Phase; allowed: boolean; W: number; H: number }) {
  if (phase.kind === "reading") {
    if (!allowed) return null;
    const y = phase.stage === "reading" ? phase.progress * H : 0;
    return (
      <motion.div
        data-scan-line
        className="absolute inset-x-0 top-0"
        initial={{ opacity: 0, y: 0 }}
        animate={{ opacity: phase.stage === "reading" ? 1 : 0.4, y }}
        transition={{ y: tweens.scan, opacity: tweens.fade }}
        style={{ height: 0 }}
      >
        {/* the soft wake above the line, then the line */}
        <div className="absolute inset-x-0 bottom-0 h-16" style={{ background: "linear-gradient(to bottom, transparent, color-mix(in oklab, var(--accent) 22%, transparent))" }} />
        <div className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" style={{ boxShadow: "0 0 12px 2px color-mix(in oklab, var(--accent) 55%, transparent)" }} />
      </motion.div>
    );
  }
  if (phase.kind !== "found") return null;
  const shown = phase.reading.words.filter((w) => phase.ocr.words[w.index].confidence >= MIN_CONFIDENCE);
  return (
    <svg aria-hidden className="absolute inset-0 overflow-visible" width={W} height={H}>
      {shown.map((w, i) => {
        const b = phase.ocr.words[w.index].bbox;
        const used = w.rowId !== null;
        // the word's box on the straightened page, carried back onto the photo (a quad, in perspective)
        const q = [
          { x: b.x0 - 2, y: b.y0 - 2 },
          { x: b.x1 + 2, y: b.y0 - 2 },
          { x: b.x1 + 2, y: b.y1 + 2 },
          { x: b.x0 - 2, y: b.y1 + 2 },
        ].map((p) => applyHomography(phase.toPlane, p));
        const d = `M${q.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("L")}Z`;
        return (
          <motion.path
            key={w.index}
            data-word-box
            data-row={w.rowId ?? ""}
            d={d}
            fill={used ? "color-mix(in oklab, var(--accent) 14%, transparent)" : "none"}
            stroke={used ? "var(--accent)" : "var(--text-faint)"}
            strokeWidth={used ? 1.5 : 1}
            strokeLinejoin="round"
            initial={allowed ? { pathLength: 0, opacity: 0 } : false}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1], delay: Math.min(i, 24) * 0.012 }}
          />
        );
      })}
    </svg>
  );
}

/**
 * The FLIP: fixed copies of the word boxes start where the boxes were and travel to their rows'
 * titles (scaling to fit), fading as they land; words that made no class fade where they are.
 */
function Flyers({ flyers, onDone }: { flyers: Flyer[]; onDone: () => void }) {
  const refs = useRef<Array<HTMLDivElement | null>>([]);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useLayoutEffect(() => {
    document.getElementById("photo-read")?.scrollIntoView({ block: "nearest" });
    const runs = flyers.map((f, i) => {
      const el = refs.current[i];
      if (!el) return Promise.resolve();
      const target = f.rowId ? document.querySelector<HTMLElement>(`[data-review-row="${f.rowId}"] [data-review-label]`) : null;
      if (!target) return animate(el, { opacity: [1, 0] }, { duration: 0.25 }).then(() => undefined);
      const to = target.getBoundingClientRect();
      const delay = Math.min(i, 16) * 0.015;
      return Promise.all([
        animate(el, { x: to.left - f.rect.left, y: to.top - f.rect.top, scaleX: Math.max(0.2, to.width / Math.max(1, f.rect.width)), scaleY: Math.max(0.2, to.height / Math.max(1, f.rect.height)) }, { ...springs.smooth, delay }),
        animate(el, { opacity: [1, 1, 0] }, { duration: 0.6, times: [0, 0.7, 1], delay }),
      ]).then(() => undefined);
    });
    void Promise.all(runs).then(() => done.current());
  }, [flyers]);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60]">
      {flyers.map((f, i) => (
        <div
          key={f.key}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className="absolute rounded-[3px] border"
          style={{
            left: f.rect.left,
            top: f.rect.top,
            width: f.rect.width,
            height: f.rect.height,
            transformOrigin: "0 0",
            borderColor: f.rowId ? "var(--accent)" : "var(--text-faint)",
            background: f.rowId ? "color-mix(in oklab, var(--accent) 14%, transparent)" : "transparent",
          }}
        />
      ))}
    </div>
  );
}
