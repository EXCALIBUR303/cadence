"use client";

import { useLiveQuery } from "@/lib/repositories/react";

/** The student's name and semester, for the sidebar's profile block and the profile menu. */
export function useMe(): { name: string; semester: number } | null | undefined {
  return useLiveQuery(async (r) => {
    const u = await r.users.current();
    return u ? { name: u.name, semester: u.semester } : null;
  }, [], { cacheKey: "sidebar-me" });
}
