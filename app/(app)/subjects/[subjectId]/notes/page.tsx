import type { Metadata } from "next";
import { RouteView } from "@/components/shell/route-view";
import { SubjectNotesScreen } from "@/components/notes/subject-notes-screen";

export const metadata: Metadata = { title: "Subject notes — Cadence" };

export default function SubjectNotesPage() {
  return (
    <RouteView>
      <SubjectNotesScreen />
    </RouteView>
  );
}
