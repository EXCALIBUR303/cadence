import type { Metadata } from "next";
import { RouteView } from "@/components/shell/route-view";
import { Suspense } from "react";
import { TodayScreen, TodaySkeleton } from "@/components/today/today-screen";

export const metadata: Metadata = { title: "Today — Cadence" };

export default function TodayPage() {
  return (
    <RouteView>
      {/* TodayScreen reads ?date=, which needs a Suspense boundary above it */}
      <Suspense fallback={<TodaySkeleton />}>
        <TodayScreen />
      </Suspense>
    </RouteView>
  );
}
