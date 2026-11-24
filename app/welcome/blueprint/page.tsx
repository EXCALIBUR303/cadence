import type { Metadata } from "next";
import { BlueprintLanding } from "@/components/landing/blueprint/blueprint-landing";
import { RouteView } from "@/components/shell/route-view";

export const metadata: Metadata = {
  title: "The Blueprint — Cadence landing concept",
  description: "One of four landing-page concepts for Cadence, shown in the dev gallery at /dev/landings.",
  robots: { index: false, follow: false },
};

/** Concept page: not linked from the app; the V2 landing at /welcome stays the production page. */
export default function Page() {
  return (
    <RouteView>
      <BlueprintLanding />
    </RouteView>
  );
}
