import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";

/**
 * The shell reads the current path (active tab, Pulse context, onboarding chrome), which is
 * request-time data on dynamic routes like /subjects/[subjectId]. Next 16 requires a
 * Suspense boundary around such reads so the rest of the page can prerender.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
