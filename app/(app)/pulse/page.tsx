import type { Metadata } from "next";
import { PulsePage } from "@/components/pulse/pulse-page";
import { RouteView } from "@/components/shell/route-view";

export const metadata: Metadata = { title: "Pulse — Cadence" };

export default function Page() {
  return (
    <RouteView>
      <PulsePage />
    </RouteView>
  );
}
