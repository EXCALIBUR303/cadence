"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useNow } from "@/lib/clock";
import { parseViewDate, stepViewDate, viewDateParam } from "./date-view";

/** A day stepped by `delta`, landing on `undefined` when that is today (so the URL carries no date). */
const stepDay = (from: number | undefined, now: number, delta: number) => {
  const next = stepViewDate(from, now, delta);
  return viewDateParam(next, now) === null ? undefined : next;
};

/**
 * The day Today shows: `undefined` for today, or the start of the day in `/today?date=`. Setting a
 * day rewrites the URL in place (replace, so Back leaves Today instead of walking through days).
 * Must sit inside a Suspense boundary (it reads the search params).
 */
export function useViewDate() {
  const now = useNow();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const raw = params.get("date");
  const viewing = useMemo(() => (now ? parseViewDate(raw, now) : undefined), [raw, now]);

  // Steps that arrive before the URL has caught up (a held arrow key) build on each other
  // instead of all starting from the day the page last showed.
  const pending = useRef<{ day: number | undefined } | null>(null);
  useEffect(() => {
    pending.current = null;
  }, [viewing]);

  const go = useCallback(
    (day: number | undefined) => {
      pending.current = { day: day === undefined ? undefined : day };
      const param = day === undefined ? null : viewDateParam(day, now);
      router.replace(param ? `${pathname}?date=${param}` : pathname, { scroll: false });
    },
    [now, pathname, router],
  );
  const step = useCallback((delta: number) => go(stepDay(pending.current ? pending.current.day : viewing, now, delta)), [go, viewing, now]);
  return { now, viewing, go, step, today: () => go(undefined) };
}
