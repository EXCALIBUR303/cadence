import type { Metadata } from "next";
import { ChartsDemo } from "@/components/dev/charts-demo";

export const metadata: Metadata = {
  title: "Charts — Cadence dev",
  robots: { index: false, follow: false },
};

/** Hidden, unlinked page: every chart with fixed data, and again with none (the empty states). */
export default function ChartsPage() {
  return <ChartsDemo />;
}
