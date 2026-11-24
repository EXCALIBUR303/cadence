import type { Metadata } from "next";
import { FocusScreen } from "@/components/focus/focus-screen";
import { RouteView } from "@/components/shell/route-view";

export const metadata: Metadata = { title: "Focus — Cadence" };

export default function FocusPage() {
  return (
    <RouteView>
      <FocusScreen />
    </RouteView>
  );
}
