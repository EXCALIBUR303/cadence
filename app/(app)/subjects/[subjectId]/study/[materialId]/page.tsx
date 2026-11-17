import type { Metadata } from "next";
import { StudyScreen } from "@/components/study/study-screen";

export const metadata: Metadata = { title: "Study — Cadence" };

export default function StudyPage() {
  return <StudyScreen />;
}
