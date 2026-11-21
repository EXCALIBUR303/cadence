import type { Metadata } from "next";
import { RouteView } from "@/components/shell/route-view";
import { SubjectsScreen } from "@/components/subjects/subjects-screen";

export const metadata: Metadata = { title: "Subjects — Cadence" };

export default function SubjectsPage() {
  return (
    <RouteView>
      <SubjectsScreen />
    </RouteView>
  );
}
