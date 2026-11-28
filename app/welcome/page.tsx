import type { Metadata } from "next";
import { DeskGateLanding } from "@/components/landing/desk-gate/desk-gate-landing";
import { RouteView } from "@/components/shell/route-view";

export const metadata: Metadata = {
  title: "Cadence — a focused semester",
  description: "Your day, your week, your exams and your PDFs, planned on one desk. Offline, on your device, no account.",
};

/**
 * The landing page: the Desk → Gate (docs/v3/LANDING-DESK-GATE.md), chosen by Sid on 2026-11-28.
 * Static: everything that depends on the visitor runs in the browser. The V2 landing is at /welcome/v2.
 */
export default function WelcomePage() {
  return (
    <RouteView>
      <DeskGateLanding />
    </RouteView>
  );
}
