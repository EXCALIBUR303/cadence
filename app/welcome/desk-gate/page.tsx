import type { Metadata } from "next";
import { DeskGateLanding } from "@/components/landing/desk-gate/desk-gate-landing";
import { RouteView } from "@/components/shell/route-view";

export const metadata: Metadata = {
  title: "The Desk → Gate — Cadence landing",
  description: "The Desk that hands over to the Gate: the landing being built from the four concepts.",
  robots: { index: false, follow: false },
};

/** Not linked from the app yet; the V2 landing at /welcome stays the production page until Sid swaps it. */
export default function Page() {
  return (
    <RouteView>
      <DeskGateLanding />
    </RouteView>
  );
}
