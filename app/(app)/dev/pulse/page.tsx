import type { Metadata } from "next";
import { RouteView } from "@/components/shell/route-view";
import { PulseDevTools } from "@/components/dev/pulse-dev-tools";

export const metadata: Metadata = {
  title: "Pulse tools — Cadence dev",
  robots: { index: false, follow: false },
};

/** Hidden: seed demo data and shift the app clock to exercise the Pulse. */
export default function PulseDevPage() {
  return (
    <RouteView>
      <PulseDevTools />
    </RouteView>
  );
}
