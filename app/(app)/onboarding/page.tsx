import type { Metadata } from "next";
import { RouteView } from "@/components/shell/route-view";
import { Onboarding } from "@/components/onboarding/onboarding";

export const metadata: Metadata = { title: "Set up — Cadence" };

export default function OnboardingPage() {
  return (
    <RouteView>
      <Onboarding />
    </RouteView>
  );
}
