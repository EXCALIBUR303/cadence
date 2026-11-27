import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ds/skeleton";
import { RouteView } from "@/components/shell/route-view";
import { ScheduleScreen } from "@/components/schedule/schedule-screen";

export const metadata: Metadata = { title: "Schedule — Cadence" };

export default function SchedulePage() {
  return (
    <RouteView>
      {/* the screen reads ?tab, ?view and ?date */}
      <Suspense fallback={<Skeleton className="h-[560px] w-full" />}>
        <ScheduleScreen />
      </Suspense>
    </RouteView>
  );
}
