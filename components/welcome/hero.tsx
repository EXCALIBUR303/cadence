"use client";

import { format } from "date-fns";
import { ViewTransition } from "react";
import { RevealText } from "@/components/motion/reveal-text";
import { TypeLine } from "@/components/motion/type-line";
import { Instrument } from "@/components/today/instrument";
import { useNow } from "@/lib/clock";
import { BRAND_MARK } from "@/lib/routes";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { demoToday } from "@/lib/welcome/demo";
import { StartButton } from "./parts";
import { WelcomeRings } from "./welcome-rings";

const noop = () => {};

/**
 * The dial at full size drawing itself, the headline word by word, one typed line, and the one
 * primary button. The dial's classes are a sample, but its sky, sun and clock are the visitor's.
 */
export function Hero({ hasData }: { hasData: boolean }) {
  const now = useNow(); // 0 while prerendering: the dial waits for the browser's clock
  const allowed = useMotionAllowed();
  const demo = now ? demoToday(now) : null;

  return (
    <section
      aria-labelledby="hero-title"
      className="mx-auto grid w-full max-w-[1180px] items-center gap-12 px-5 pb-20 pt-4 sm:px-8 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:pb-28 md:pt-10 lg:gap-16"
    >
      <div className="flex min-w-0 flex-col gap-6">
        <p className="h-7 font-display text-lg italic text-text-muted">{now ? `${format(now, "EEEE d MMMM")}, in the colours of your sky` : ""}</p>
        <h1 id="hero-title" className="font-display text-[clamp(3rem,7.2vw,6rem)] leading-[0.95] tracking-[-0.025em] [text-wrap:balance]" style={{ fontWeight: 420 }}>
          <RevealText stagger={0.07} delay={0.15}>
            Your semester, on one clock.
          </RevealText>
        </h1>
        <TypeLine delay={1.1} className="max-w-[34ch] text-lg text-text-muted sm:text-xl">
          Classes, exams, PDFs and notes — offline, on this device.
        </TypeLine>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 pt-2">
          <StartButton hasData={hasData} />
          <a href="#week" className="py-2 text-sm text-text-muted underline-offset-4 transition-colors hover:text-text hover:underline">
            See how it works ↓
          </a>
        </div>
      </div>

      <div className="mx-auto w-[min(84vw,30rem)] md:w-full md:max-w-[33rem]">
        <div className="relative">
          <WelcomeRings />
          {/* "Start your semester" flies this dial into onboarding's wordmark */}
          <ViewTransition name={BRAND_MARK} share="brand" default="none">
            <div className="aspect-square w-full">
              {demo && (
                <Instrument
                  className="w-full"
                  now={now}
                  classes={demo.classes}
                  pins={demo.pins}
                  exam={demo.exam}
                  hasTimetable
                  interactive={false}
                  onSkip={noop}
                  onRestore={noop}
                  enter={allowed}
                />
              )}
            </div>
          </ViewTransition>
        </div>
        <p className="mt-5 text-center font-mono text-[11px] uppercase tracking-[0.16em] text-text-faint">A sample day, on your clock and your sky</p>
      </div>
    </section>
  );
}
