import type { Metadata } from "next";
import { DataSmoke } from "@/components/dev/data-smoke";

export const metadata: Metadata = {
  title: "Data smoke — Cadence dev",
  robots: { index: false, follow: false },
};

/** Hidden, unlinked: runs the repository layer against real browser IndexedDB. */
export default function DataPage() {
  return <DataSmoke />;
}
