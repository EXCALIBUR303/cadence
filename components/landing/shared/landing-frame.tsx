"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { EnterLink } from "@/components/motion/entry-curtain";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { cx } from "@/lib/cx";
import { conceptById, type ConceptId } from "../concepts";
import { LandingProvider, useLanding } from "./landing-context";
import { useDestination } from "./use-destination";

/** The label on Enter: a returning device opens its semester, a new one starts it. */
export function enterLabel(hasUser: boolean): string {
  return hasUser ? "Open your semester" : "Start your semester";
}

/** The wordmark without its link: "Cadence." with the full stop in terracotta (A6). */
function Mark() {
  return (
    <span className="font-display text-[1.6rem] leading-none tracking-tight" style={{ fontWeight: 480 }}>
      Cadence
      <span style={{ color: "var(--accent-terracotta)" }}>.</span>
    </span>
  );
}

/** The one primary action of a landing: a real link to onboarding or Today, with the iris curtain on a plain click. */
export function EnterButton({ className, size = "md" }: { className?: string; size?: "md" | "lg" }) {
  const { href, hasUser } = useDestination();
  const { entry } = useLanding();
  // a landing with its own hand-off takes the plain click; anything else stays the link's own
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    const run = entry.current;
    if (!run || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    run(e.detail === 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: e.clientX, y: e.clientY });
  };
  return (
    <EnterLink
      href={href}
      onClick={onClick}
      data-enter
      className={cx(
        "inline-flex items-center justify-center whitespace-nowrap rounded-pill font-medium shadow-elev-2 transition-[filter,transform] hover:brightness-105 active:scale-[0.98]",
        size === "lg" ? "min-h-12 px-7 text-base" : "min-h-10 px-5 text-sm pointer-coarse:min-h-11",
        className,
      )}
      style={{ background: "var(--accent-terracotta)", color: "var(--accent-fg)" }}
    >
      {enterLabel(hasUser)}
    </EnterLink>
  );
}

/** "Skip intro": appears 600 ms in (and on Esc, always), and goes once the intro has finished. */
function SkipIntro() {
  const { reduced, done, controls } = useLanding();
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setLate(true), 600);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) controls.current?.skip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [controls]);

  if (reduced || done || !late) return null;
  return (
    <button
      type="button"
      onClick={() => controls.current?.skip()}
      className="rounded-pill border border-border-strong px-4 py-2 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text pointer-coarse:min-h-11"
    >
      Skip intro
    </button>
  );
}

function Frame({ concept, children }: { concept: ConceptId; children: ReactNode }) {
  const { reduced, done } = useLanding();
  const name = conceptById(concept).name;
  return (
    <div
      data-landing={concept}
      data-intro={done ? "done" : "playing"}
      data-reduced={reduced ? "" : undefined}
      className="relative isolate flex min-h-dvh flex-col overflow-x-clip text-text"
    >
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-pill focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:text-accent-fg"
      >
        Skip to content
      </a>
      <header className="relative z-20 mx-auto flex w-full max-w-[1180px] items-center justify-between gap-3 px-5 py-5 sm:px-8" aria-label={`${name} landing page`}>
        <Mark />
        <div className="flex items-center gap-2">
          <SkipIntro />
          <ThemeToggle />
          <div className="hidden sm:block">
            <EnterButton />
          </div>
        </div>
      </header>
      <main id="landing-main" className="flex flex-col">
        {children}
      </main>
      <footer className="mx-auto w-full max-w-[1180px] px-5 pb-10 pt-6 text-xs text-text-faint sm:px-8">
        Cadence keeps everything in this browser. Anything shown on this page that is not yours is a labelled sample.
      </footer>
    </div>
  );
}

/**
 * The chrome all four concepts share (docs/v3/ARCHITECTURE.md §5): the wordmark, Skip intro, the
 * theme toggle and Enter. It also carries the landing's motion state (`reduced`, `done`) and the
 * timeline controls through context, so a concept only builds its timeline with
 * `useLandingTimeline` and puts its own hero in `children`.
 */
export function LandingFrame({ concept, children }: { concept: ConceptId; children: ReactNode }) {
  return (
    <LandingProvider>
      <Frame concept={concept}>{children}</Frame>
    </LandingProvider>
  );
}
