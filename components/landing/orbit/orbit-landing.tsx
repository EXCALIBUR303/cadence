"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Backdrop } from "@/components/art/backdrop";
import { RevealText } from "@/components/motion/reveal-text";
import { useEntryCurtain } from "@/components/motion/entry-curtain";
import { useNow } from "@/lib/clock";
import { cinematic } from "@/lib/motion";
import { useMediaQuery } from "@/lib/use-media-query";
import { conceptById } from "../concepts";
import { EnterButton, LandingFrame } from "../shared/landing-frame";
import { useLanding } from "../shared/landing-context";
import { LandingSections } from "../shared/landing-sections";
import { OrbitStage } from "./orbit-stage";
import { useOrbitModules } from "./use-orbit-data";

/** The intro is over once the last module has settled: it leaves at 1.1 s and its spring is still for good by about 2.4 s. */
const INTRO_MS = 2400;

/**
 * The Orbit's first screen (docs/v3/ARCHITECTURE.md §5.2): Motion only, no GSAP and no Three.js.
 * Selecting a module (click, Enter or Space) dims the others, grows the chosen card to fill the
 * screen (a Motion shared-layout move, 0.4 s), then the iris curtain, then its section: the
 * visitor's own for a returning one, onboarding for a new one. On a phone a first tap shows what
 * a module says and a second tap enters. Reduced motion: a still ring, and selecting goes straight in.
 */
function OrbitHero({ phone }: { phone: boolean }) {
  const now = useNow();
  const modules = useOrbitModules(now);
  const { reduced, register, setDone } = useLanding();
  const { enter } = useEntryCurtain();
  const [selected, setSelected] = useState<number | null>(null);
  const [armed, setArmed] = useState<number | null>(null);
  const [skipped, setSkipped] = useState(false);
  const went = useRef(false);
  const origin = useRef({ x: 0, y: 0 });
  const c = conceptById("orbit");

  // Skip intro: the frame's button and Esc come here
  useEffect(() => {
    if (reduced) {
      setDone(true);
      register(null);
      return;
    }
    register({
      skip: () => {
        setSkipped(true);
        setDone(true);
      },
      replay: () => {},
    });
    const t = window.setTimeout(() => setDone(true), INTRO_MS);
    return () => {
      window.clearTimeout(t);
      register(null);
    };
  }, [reduced, register, setDone]);

  // if the route keeps this page alive but hidden and the visitor comes back, it starts closed
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resetting local state when the page is shown again
    setSelected(null);
    went.current = false;
  }, []);

  const go = () => {
    if (went.current || selected === null) return;
    went.current = true;
    void enter(modules[selected].href, origin.current);
  };

  const onSelect = (i: number) => {
    if (selected !== null) return;
    if (phone && armed !== i) return void setArmed(i); // the first tap shows the details
    origin.current = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    if (reduced) return void enter(modules[i].href);
    setSelected(i);
    // if the shared-layout move cannot run for any reason, still go in
    window.setTimeout(() => {
      if (!went.current) {
        went.current = true;
        void enter(modules[i].href, origin.current);
      }
    }, 900);
  };

  const m = armed !== null ? modules[armed] : null;
  return (
    <section aria-labelledby="concept-title" className="relative mx-auto flex w-full max-w-[1180px] flex-col gap-6 px-5 pb-16 pt-6 sm:px-8 md:pt-10">
      <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <Backdrop slot="orbit" className="hidden md:block" />
        <div className="relative flex flex-col gap-3">
          <p className="type-label">{c.name}</p>
          <h1 id="concept-title" className="type-display-xl max-w-[12ch]" aria-label={c.tagline}>
            <RevealText stagger={0.07} delay={0.1} play={!reduced && !skipped}>
              {c.tagline}
            </RevealText>
          </h1>
        </div>
        <div className="relative flex flex-wrap items-center gap-x-6 gap-y-3 md:pb-3">
          <EnterButton size="lg" />
          <a href="#week" className="py-2 text-sm text-text-muted underline-offset-4 transition-colors hover:text-text hover:underline">
            How it works ↓
          </a>
        </div>
      </div>

      <OrbitStage key={skipped ? "skipped" : "play"} modules={modules} phone={phone} now={now} onSelect={onSelect} selected={selected} armed={armed} instant={skipped} />

      {phone && (
        <div aria-live="polite" className="min-h-24 rounded-card border border-border bg-surface-1 p-4 text-sm">
          {m ? (
            <>
              <p className="type-label">{m.name}</p>
              <p className="mt-1 font-medium">{m.headline}</p>
              <p className="text-text-muted">{m.detail}</p>
              <p className="mt-2 text-xs text-accent">Tap {m.name} again to open it</p>
            </>
          ) : (
            <p className="text-text-muted">Drag the ring to turn it. Tap a part to see what it holds.</p>
          )}
        </div>
      )}

      {/* the chosen card, grown to fill the screen (in the tree, so it goes with the page if the route keeps it hidden) */}
      {selected !== null && (
        <motion.div
          layoutId={`orbit-${modules[selected].id}`}
          data-orbit-open
          transition={{ duration: 0.4, ease: cinematic.ease }}
          onLayoutAnimationComplete={go}
          className="surface-l3 fixed inset-0 z-[60]"
          style={{ borderRadius: 0 }}
          aria-hidden
        />
      )}
    </section>
  );
}

export function OrbitLanding() {
  const phone = useMediaQuery("(max-width: 767px)");
  return (
    <LandingFrame concept="orbit">
      <OrbitHero key={phone ? "phone" : "desktop"} phone={phone} />
      <LandingSections />
    </LandingFrame>
  );
}
