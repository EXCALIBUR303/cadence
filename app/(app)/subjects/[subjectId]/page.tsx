import type { Metadata } from "next";
import { SubjectScreen } from "@/components/subjects/subject-screen";

export const metadata: Metadata = { title: "Subject — Cadence" };

export default function SubjectPage() {
  return <SubjectScreen />;
}
