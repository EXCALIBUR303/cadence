import type { Metadata } from "next";
import { RouteView } from "@/components/shell/route-view";
import { Welcome } from "@/components/welcome/welcome";

export const metadata: Metadata = {
  title: "Cadence — the V2 landing",
  description: "The V2 landing page, kept for reference after the Desk → Gate became the landing at /welcome.",
  robots: { index: false, follow: false },
};

/** The V2 landing (PLAN_V2_MOTION §5), kept as it was. Not linked from the app; /welcome is the Desk → Gate since V3. */
export default function WelcomeV2Page() {
  return (
    <RouteView>
      <Welcome />
    </RouteView>
  );
}
