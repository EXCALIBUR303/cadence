import type { Metadata } from "next";
import { RouteView } from "@/components/shell/route-view";
import { ScheduleScreen } from "@/components/schedule/schedule-screen";

export const metadata: Metadata = { title: "Schedule — Cadence" };

export default function SchedulePage() {
  return (
    <RouteView>
      <ScheduleScreen />
    </RouteView>
  );
}
