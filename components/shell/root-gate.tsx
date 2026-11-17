"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { getRepositories } from "@/lib/repositories";

/** `/` → onboarding for first-time visitors, Today for everyone else. */
export function RootGate() {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let hasUser = false;
      try {
        hasUser = !!(await getRepositories().users.current());
      } catch {
        // no IndexedDB: onboarding will explain storage is unavailable
      }
      if (!cancelled) router.replace(hasUser ? "/today" : "/onboarding");
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return <div className="flex min-h-dvh items-center justify-center" aria-busy="true" aria-label="Loading Cadence" />;
}
