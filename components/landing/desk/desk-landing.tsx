"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Backdrop } from "@/components/art/backdrop";
import { useEntryCurtain } from "@/components/motion/entry-curtain";
import { useNow } from "@/lib/clock";
import { cinematic, gsapEase, stage } from "@/lib/motion";
import { useMediaQuery } from "@/lib/use-media-query";
import { conceptById } from "../concepts";
import { LandingFrame, enterLabel } from "../shared/landing-frame";
import { useLanding } from "../shared/landing-context";
import { LandingSections } from "../shared/landing-sections";
import { Tagline, taglineIn } from "../shared/tagline";
import { useDestination } from "../shared/use-destination";
import { useLandingTimeline } from "../shared/use-landing-timeline";
import { DESKTOP, DeskScene, PHONE, deskIn, useParallax } from "./desk-scene";
import { useDeskDay } from "./use-desk-day";

const PAGE = "desk-page";

/**
 * The Desk's first screen (docs/v3/ARCHITECTURE.md §5.4): the tagline over a desk seen from
 * above whose notebook writes today. One master timeline (about 3.8 s), then "Open today": the
 * notebook's page grows to fill the screen (a Motion shared-layout move, 0.4 s) and hands over to
 * the iris curtain and then to the app. Reduced motion: the finished desk, no parallax, and Open
 * today goes straight in.
 */
function DeskHero({ phone }: { phone: boolean }) {
  const scope = useRef<HTMLElement>(null);
  const layout = phone ? PHONE : DESKTOP;
  const now = useNow();
  const day = useDeskDay(now);
  const { reduced, done } = useLanding();
  const { href, hasUser } = useDestination();
  const { enter } = useEntryCurtain();
  const fine = useMediaQuery("(hover: hover) and (pointer: fine) and (min-width: 768px)");
  const parallax = useParallax(scope, fine && !reduced && done && !phone);
  const [opening, setOpening] = useState(false);
  const origin = useRef({ x: 0, y: 0 });
  const went = useRef(false);
  const c = conceptById("desk");

  // If the route keeps this page alive (hidden) and the visitor comes back, it starts closed.
  // Effects re-run when a hidden page is shown again, which is exactly when this is needed.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resetting local state when the page is shown again
    setOpening(false);
    went.current = false;
  }, []);

  useLandingTimeline(scope, (b) => {
    taglineIn(b, 0.2);
    deskIn(b, layout, 0);
    b.tl.fromTo("[data-desk-cta]", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: stage.phrase, ease: gsapEase.out }, 3.8);
  });

  const go = () => {
    if (went.current) return;
    went.current = true;
    void enter(href, origin.current);
  };

  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (opening) return;
    origin.current = e.detail === 0 ? { x: window.innerWidth / 2, y: window.innerHeight / 2 } : { x: e.clientX, y: e.clientY };
    if (reduced) return void enter(href);
    setOpening(true);
    // if the shared-layout move cannot run for any reason, still go in
    window.setTimeout(go, 900);
  };

  return (
    <section ref={scope} aria-labelledby="concept-title" className="relative mx-auto flex w-full max-w-[1180px] flex-col gap-8 px-5 pb-16 pt-6 sm:px-8 md:pt-10">
      <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <Backdrop slot="desk" className="hidden md:block" />
        <div className="relative flex flex-col gap-3">
          <p className="type-label">{c.name}</p>
          <Tagline text={c.tagline} className="max-w-[16ch]" />
        </div>
        <div data-desk-cta data-desk-hide data-engine="gsap" className="relative flex flex-wrap items-center gap-x-6 gap-y-3 md:pb-3">
          <a
            href={href}
            onClick={open}
            data-enter
            className="inline-flex min-h-12 items-center justify-center whitespace-nowrap rounded-pill px-7 text-base font-medium shadow-elev-2 transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
            style={{ background: "var(--accent-terracotta)", color: "var(--accent-fg)" }}
          >
            {hasUser ? "Open today" : enterLabel(false)}
          </a>
          <a href="#week" className="py-2 text-sm text-text-muted underline-offset-4 transition-colors hover:text-text hover:underline">
            How it works ↓
          </a>
        </div>
      </div>

      <DeskScene layout={layout} day={day} now={now} parallax={parallax} opening={opening} pageLayoutId={PAGE} />

      {/* Open today: the page, grown to fill the screen */}
      {/* in the tree, not a portal: if the route keeps this page alive but hidden, the sheet is hidden with it */}
      {opening && (
        <motion.div
          layoutId={PAGE}
          data-desk-open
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

export function DeskLanding() {
  const phone = useMediaQuery("(max-width: 767px)");
  return (
    <LandingFrame concept="desk">
      <DeskHero key={phone ? "phone" : "desktop"} phone={phone} />
      <LandingSections />
    </LandingFrame>
  );
}
