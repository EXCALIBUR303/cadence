import type { Metadata } from "next";
import { RouteView } from "@/components/shell/route-view";
import { StudyScreen } from "@/components/study/study-screen";

export const metadata: Metadata = { title: "Study — Cadence" };

export default function StudyPage() {
  return (
    <RouteView>
      <StudyScreen />
    </RouteView>
  );
}
