import type { Metadata } from "next";
import { ProgressScreen } from "@/components/progress/progress-screen";
import { RouteView } from "@/components/shell/route-view";

export const metadata: Metadata = { title: "Analytics — Cadence" };

export default function ProgressPage() {
  return (
    <RouteView>
      <ProgressScreen />
    </RouteView>
  );
}
