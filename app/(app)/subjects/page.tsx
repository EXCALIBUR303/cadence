import type { Metadata } from "next";
import { SubjectsScreen } from "@/components/subjects/subjects-screen";

export const metadata: Metadata = { title: "Subjects — Cadence" };

export default function SubjectsPage() {
  return <SubjectsScreen />;
}
