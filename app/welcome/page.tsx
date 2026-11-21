import type { Metadata } from "next";
import { RouteView } from "@/components/shell/route-view";
import { Welcome } from "@/components/welcome/welcome";

export const metadata: Metadata = {
  title: "Cadence — your semester, on one clock",
  description: "Classes, exams, PDFs and notes on one 24-hour clock. Offline, on your device, no account.",
};

/** The landing page (PLAN_V2_MOTION §5). Static: everything that depends on the visitor runs in the browser. */
export default function WelcomePage() {
  return (
    <RouteView>
      <Welcome />
    </RouteView>
  );
}
