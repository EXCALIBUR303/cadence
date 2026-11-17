import type { Metadata } from "next";
import { Onboarding } from "@/components/onboarding/onboarding";

export const metadata: Metadata = { title: "Set up — Cadence" };

export default function OnboardingPage() {
  return <Onboarding />;
}
