import type { Metadata } from "next";
import { RouteView } from "@/components/shell/route-view";
import { TodayScreen } from "@/components/today/today-screen";

export const metadata: Metadata = { title: "Today — Cadence" };

export default function TodayPage() {
  return (
    <RouteView>
      <TodayScreen />
    </RouteView>
  );
}
