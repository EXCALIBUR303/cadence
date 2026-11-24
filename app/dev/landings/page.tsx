import type { Metadata } from "next";
import { LandingsGallery } from "@/components/dev/landings-gallery";

export const metadata: Metadata = {
  title: "Landing concepts — Cadence dev",
  robots: { index: false, follow: false },
};

/** Hidden, unlinked page: the four landing concepts side by side, one at a time, at real device sizes. */
export default function LandingsPage() {
  return <LandingsGallery />;
}
