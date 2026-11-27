"use client";

import { startOfDay } from "date-fns";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useNow } from "@/lib/clock";
import { parseScheduleView, scheduleQuery, stepAnchor, type CalendarView, type ScheduleTab, type ScheduleView } from "./calendar";

type Patch = Partial<{ tab: ScheduleTab; view: CalendarView; date: number }>;

/**
 * Which part of Schedule is showing, kept in the URL (`/schedule?tab=exams`, `?view=month`,
 * `?date=2026-12-02`) so the sidebar's Calendar item, Today's links and a reload all land in the
 * same place. Changes rewrite the URL in place (replace), and steps that arrive before the URL has
 * caught up (a held arrow key) build on each other. Needs a Suspense boundary (it reads the params).
 */
export function useScheduleView() {
  const now = useNow();
  const today = startOfDay(now).getTime();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const tabRaw = params.get("tab");
  const viewRaw = params.get("view");
  const dateRaw = params.get("date");
  const v = useMemo<ScheduleView>(
    () => parseScheduleView((k) => (k === "tab" ? tabRaw : k === "view" ? viewRaw : k === "date" ? dateRaw : null), today),
    [tabRaw, viewRaw, dateRaw, today],
  );

  const pending = useRef<{ tab: ScheduleTab; view: CalendarView; date: number } | null>(null);
  useEffect(() => {
    pending.current = null;
  }, [v]);

  const go = useCallback(
    (patch: Patch) => {
      const base = pending.current ?? { tab: v.tab, view: v.view, date: v.anchor };
      const next = { ...base, ...patch };
      pending.current = next;
      router.replace(`${pathname}${scheduleQuery(next, today)}`, { scroll: false });
    },
    [v, pathname, router, today],
  );
  const step = useCallback(
    (delta: number) => {
      const base = pending.current ?? { view: v.view, date: v.anchor };
      go({ date: stepAnchor(base.date, base.view, delta) });
    },
    [go, v],
  );
  return { ...v, now, today, go, step, backToToday: () => go({ date: today }) };
}
