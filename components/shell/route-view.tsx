"use client";

import { ViewTransition, useLayoutEffect, useRef } from "react";
import { usePrefs } from "@/lib/prefs";
import { currentRouteMove, playRoute, routeMove, setRouteMove } from "@/lib/route-motion";

type Snapshot = Parameters<typeof playRoute>[0];
/** React's ViewTransitionInstance, with the pseudo-element handles its types leave out. */
type Instance = { old: Snapshot; new: Snapshot };

const reduced = () => usePrefs.getState().reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Module-level, so the leaving page (rendered before anyone knew where it was going) and the
// arriving one both read the move the shell worked out for this navigation.
function onExit(vt: unknown) {
  if (!reduced()) playRoute((vt as Instance).old, currentRouteMove(), "old");
}
function onEnter(vt: unknown) {
  if (!reduced()) playRoute((vt as Instance).new, currentRouteMove(), "new");
}

/**
 * Wraps one page so its route change animates (PLAN_V2_MOTION §3). It has to live in each page,
 * not in the layout: layouts persist across navigations, so only pages enter and exit. The
 * shell header and bottom bar are named separately in globals.css and stay put.
 *
 * Named elements inside (a subject's card → header morph, its chip and title) still fly on
 * their own above the sliding page.
 */
export function RouteView({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="route" exit="route" default="none" onEnter={onEnter} onExit={onExit}>
      <div data-route-view>{children}</div>
    </ViewTransition>
  );
}

/**
 * Works out which way each navigation moves. Called by the shell, which persists, so it sees
 * both paths; its layout effect runs inside the commit, before React hands the snapshots over.
 */
export function useRouteMoves(pathname: string) {
  const last = useRef(pathname);
  useLayoutEffect(() => {
    if (last.current === pathname) return;
    setRouteMove(routeMove(last.current, pathname));
    last.current = pathname;
  }, [pathname]);
}
