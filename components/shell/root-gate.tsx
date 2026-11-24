"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { readHasUser, rootHref } from "@/lib/landing/destination";
import { getRepositories } from "@/lib/repositories";

/** `/` → the landing page for a device with no data, Today for everyone else. */
export function RootGate() {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // no IndexedDB counts as a new device: onboarding will explain storage is unavailable
      const hasUser = await readHasUser(getRepositories);
      if (!cancelled) router.replace(rootHref(hasUser));
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return <div className="flex min-h-dvh items-center justify-center" aria-busy="true" aria-label="Loading Cadence" />;
}
