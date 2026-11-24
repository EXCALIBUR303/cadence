"use client";

import { AnimatePresence, animate, motion, useAnimationFrame, useMotionValue, useSpring, useTransform, type MotionValue, type PanInfo } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type SVGProps } from "react";
import { Instrument } from "@/components/today/instrument";
import { NavScheduleIcon, NavStudyIcon, NavSubjectsIcon } from "@/components/shell/icons";
import { DEG_PER_SECOND, angleOf, nextIndex, ringPoint, rotationToFront, type OrbitId, type OrbitModule } from "@/lib/landing/orbit";
import { springs, tweens } from "@/lib/motion";
import { demoToday } from "@/lib/welcome/demo";
import { useLanding } from "../shared/landing-context";
import { useAmbient } from "../shared/use-ambient";
import { useStageScale } from "../shared/use-stage-scale";

const noop = () => {};

const ExamIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
    <path d="M6 3h9l4 4v14H6z" />
    <path d="M15 3v4h4M9 12h7M9 16h5" />
  </svg>
);
const ProgressIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
    <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />
  </svg>
);
const ICON: Record<OrbitId, (p: SVGProps<SVGSVGElement>) => ReactNode> = { study: NavStudyIcon, subjects: NavSubjectsIcon, schedule: NavScheduleIcon, exams: ExamIcon, progress: ProgressIcon };

/** The two layouts: a tilted ring on desktop and tablet, a flat ring of small modules on a phone (§5.2). */
export const TILTED = { w: 1000, h: 560, radius: 300, tilt: 62, card: 156, dial: 300 } as const;
export const FLAT = { w: 348, h: 348, radius: 132, tilt: 0, card: 64, dial: 200 } as const;
type Geometry = typeof TILTED | typeof FLAT;

/** One module: flies out from the centre, sits on the ring, faces the viewer, lifts when asked. */
function ModuleView({
  i,
  mod,
  geo,
  rotation,
  active,
  armed,
  selected,
  reduced,
  onActive,
  onBring,
  onSelect,
  setRef,
}: {
  i: number;
  mod: OrbitModule;
  geo: Geometry;
  rotation: MotionValue<number>;
  active: number | null;
  armed: number | null;
  selected: number | null;
  reduced: boolean;
  onActive: (i: number | null) => void;
  onBring: (i: number) => void;
  onSelect: (i: number) => void;
  setRef: (el: HTMLButtonElement | null) => void;
}) {
  const reveal = useMotionValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return void reveal.set(1);
    const a = animate(reveal, 1, { ...springs.gentle, delay: 0.5 + i * 0.12 });
    return () => a.stop();
  }, [i, reduced, reveal]);

  const x = useTransform([rotation, reveal], ([r, v]: number[]) => ringPoint(angleOf(i, r), geo.radius).x * v);
  const y = useTransform([rotation, reveal], ([r, v]: number[]) => ringPoint(angleOf(i, r), geo.radius).y * v);
  const lifted = active === i || armed === i;
  const flat = geo.tilt === 0;
  const Icon = ICON[mod.id];
  const mine = selected === i;
  const others = selected !== null && !mine;

  return (
    <motion.div className="pointer-events-none absolute left-1/2 top-1/2" style={{ x, y, rotateX: -geo.tilt, width: geo.card, height: flat ? geo.card : undefined, marginLeft: -geo.card / 2, marginTop: flat ? -geo.card / 2 : -40, transformStyle: "preserve-3d" }}>
      <motion.div animate={{ z: lifted ? 40 : 0, opacity: others ? 0.3 : 1, translateY: others ? 12 : 0 }} transition={others || selected !== null ? { duration: 0.25 } : springs.settle} style={{ transformStyle: "preserve-3d" }} className="pointer-events-none relative">
        {mine ? (
          // the chosen card has become the full-screen sheet; keep its place so nothing jumps
          <div aria-hidden style={{ width: geo.card, height: flat ? geo.card : 80 }} />
        ) : (
          <motion.button
            ref={setRef}
            type="button"
            layoutId={`orbit-${mod.id}`}
            data-orbit-module={mod.id}
            aria-label={flat ? `${mod.name}: ${mod.headline}` : undefined}
            onClick={() => onSelect(i)}
            onPointerEnter={() => onActive(i)}
            onPointerLeave={() => onActive(null)}
            onFocus={() => {
              onActive(i);
              onBring(i);
            }}
            onBlur={() => onActive(null)}
            className={`${lifted ? "surface-l4" : "surface-l2"} pointer-events-auto relative flex w-full text-left text-text outline-offset-4 transition-shadow ${
              flat ? "h-full flex-col items-center justify-center gap-1 rounded-pill border border-border-strong" : "min-h-20 flex-col gap-1 rounded-card border border-border-strong p-3"
            }`}
            style={{ borderRadius: flat ? 9999 : 10 }}
          >
            <span className="flex items-center gap-1.5 text-text-muted">
              <Icon width={flat ? 22 : 16} height={flat ? 22 : 16} />
              <span className={flat ? "sr-only" : "type-label"}>{mod.name}</span>
            </span>
            {!flat && <span className="line-clamp-1 text-sm font-medium">{mod.headline}</span>}
            {flat && <span className="text-[10px] leading-none text-text-muted">{mod.name}</span>}
          </motion.button>
        )}
        {/* the detail unfolds below the module (desktop); on a phone it is shown under the ring */}
        <AnimatePresence>
          {!flat && active === i && selected === null && (
            <motion.div
              initial={{ opacity: 0, y: -6, scaleY: 0.92 }}
              animate={{ opacity: 1, y: 0, scaleY: 1 }}
              exit={{ opacity: 0 }}
              transition={springs.snappy}
              style={{ transformOrigin: "top center" }}
              className="surface-l4 pointer-events-none absolute left-0 top-full z-10 mt-2 w-[212px] rounded-card border border-border-strong p-3 text-sm"
            >
              <p className="text-text-muted">{mod.detail}</p>
              <p className="mt-2 text-xs font-medium text-accent">Open {mod.name} →</p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

/**
 * The ring and its dial (docs/v3/ARCHITECTURE.md §5.2). The stage has a 1400 px perspective, the
 * ring plane is tilted 62° on desktop and tablet (flat on a phone), and every module is turned
 * back by the same angle so it faces the viewer: real `<button>`s, crisp text, focusable. The
 * ring turns once a minute (a motion value advanced per frame, transform only) and stops, with a
 * settle spring, while the pointer or focus is on it, the tab is hidden or the ring is off screen.
 * Drag turns it with inertia; ← → Home End move around it and bring the module to the front.
 * Reduced motion and phones: no autorotation.
 */
export function OrbitStage({
  modules,
  phone,
  now,
  onSelect,
  selected,
  armed,
  instant,
}: {
  modules: OrbitModule[];
  phone: boolean;
  now: number;
  onSelect: (i: number) => void;
  selected: number | null;
  armed: number | null;
  /** skip the entrance (Skip intro): everything starts in its place */
  instant: boolean;
}) {
  const geo: Geometry = phone ? FLAT : TILTED;
  const { reduced: reducedMotion } = useLanding();
  const reduced = reducedMotion; // rotation, inertia and focus moves
  const { ref: fit, scale } = useStageScale(geo.w);
  const area = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const rotation = useMotionValue(0);
  const speed = useSpring(0, { stiffness: 120, damping: 28 });
  const ambient = useAmbient(area);
  const [active, setActive] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const moved = useRef(0);

  // autorotation: desktop and tablet, full motion only, and only while the rules allow it
  const running = ambient && !phone && !reduced && !dragging && selected === null && active === null;
  useEffect(() => {
    speed.set(running ? 1 : 0);
  }, [running, speed]);
  useAnimationFrame((_, delta) => {
    const s = speed.get();
    if (s > 0.001) rotation.set(rotation.get() + DEG_PER_SECOND * s * (delta / 1000));
  });

  const bringToFront = (i: number) => {
    if (reduced) return void rotation.set(rotationToFront(i, rotation.get()));
    animate(rotation, rotationToFront(i, rotation.get()), springs.settle);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const from = buttons.current.findIndex((b) => b === document.activeElement);
    const next = nextIndex(from < 0 ? 0 : from, e.key, modules.length);
    if (next === null || from < 0) return;
    e.preventDefault();
    buttons.current[next]?.focus();
    bringToFront(next);
  };

  const onPan = (_: PointerEvent, info: PanInfo) => {
    moved.current += Math.abs(info.delta.x);
    rotation.set(rotation.get() + info.delta.x * 0.35);
  };
  const onPanEnd = (_: PointerEvent, info: PanInfo) => {
    setDragging(false);
    if (reduced) return;
    animate(rotation, rotation.get() + info.velocity.x * 0.35 * 0.3, { type: "inertia", velocity: info.velocity.x * 0.35, power: 0.3, timeConstant: 320 });
  };

  const demo = now ? demoToday(now) : null;

  return (
    <div ref={fit} className="relative mx-auto w-full" style={{ height: geo.h * scale, maxWidth: geo.w }}>
      <motion.div
        ref={area}
        data-orbit-stage
        data-orbit-flat={phone ? "" : undefined}
        onPanStart={() => {
          moved.current = 0;
          setDragging(true);
        }}
        onPan={onPan}
        onPanEnd={onPanEnd}
        onClickCapture={(e) => {
          // a drag that ends over a module must not count as a click on it
          if (moved.current > 6) {
            e.stopPropagation();
            e.preventDefault();
            moved.current = 0;
          }
        }}
        onKeyDown={onKeyDown}
        role="group"
        aria-label="Cadence's five parts, arranged in a ring. Drag to turn it, or use the arrow keys."
        className="absolute left-0 top-0 touch-pan-y select-none"
        style={{ width: geo.w, height: geo.h, transform: `scale(${scale})`, transformOrigin: "top left", perspective: 1400 }}
      >
        <motion.div className="pointer-events-none absolute inset-0" style={{ rotateX: geo.tilt, transformStyle: "preserve-3d" }}>
          {/* the orbit's path, drawn on the ring's plane */}
          <svg aria-hidden className="absolute left-1/2 top-1/2 text-stone-faint" width={geo.radius * 2} height={geo.radius * 2} style={{ marginLeft: -geo.radius, marginTop: -geo.radius }} viewBox="0 0 100 100" fill="none">
            <motion.circle cx={50} cy={50} r={49.5} stroke="currentColor" strokeWidth={0.25} strokeDasharray="1 1.2" initial={reduced || instant ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={tweens.ink} />
          </svg>
          {/* the dial, upright in the middle */}
          <motion.div
            className="pointer-events-none absolute left-1/2 top-1/2"
            style={{ width: geo.dial, height: geo.dial, marginLeft: -geo.dial / 2, marginTop: -geo.dial / 2, rotateX: -geo.tilt }}
            initial={reduced || instant ? false : { scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={tweens.ink}
          >
            {demo && <Instrument className="size-full" now={now} classes={demo.classes} pins={demo.pins} exam={demo.exam} hasTimetable interactive={false} onSkip={noop} onRestore={noop} enter={!reduced && !instant} />}
          </motion.div>
          {modules.map((m, i) => (
            <ModuleView
              key={m.id}
              i={i}
              mod={m}
              geo={geo}
              rotation={rotation}
              active={active}
              armed={armed}
              selected={selected}
              reduced={reduced || instant}
              onActive={setActive}
              onBring={bringToFront}
              onSelect={onSelect}
              setRef={(el) => {
                buttons.current[i] = el;
              }}
            />
          ))}
        </motion.div>
      </motion.div>
    </div>
  );
}
