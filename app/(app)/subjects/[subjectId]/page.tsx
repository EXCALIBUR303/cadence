import type { Metadata } from "next";
import { RouteView } from "@/components/shell/route-view";
import { SubjectScreen } from "@/components/subjects/subject-screen";

export const metadata: Metadata = { title: "Subject — Cadence" };

export default function SubjectPage() {
  return (
    <RouteView>
      <SubjectScreen />
    </RouteView>
  );
}
