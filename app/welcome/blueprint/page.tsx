import type { Metadata } from "next";
import { ConceptStub } from "@/components/landing/shared/concept-stub";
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
      <ConceptStub concept="blueprint" />
    </RouteView>
  );
}
