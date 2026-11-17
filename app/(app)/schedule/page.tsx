import type { Metadata } from "next";
import { ScheduleScreen } from "@/components/schedule/schedule-screen";

export const metadata: Metadata = { title: "Schedule — Cadence" };

export default function SchedulePage() {
  return <ScheduleScreen />;
}
