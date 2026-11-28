"use client";

import { usePathname } from "next/navigation";

export interface RouteIds {
  subjectId?: string;
  materialId?: string;
}

/**
 * The subject and material ids in the current URL (`/subjects/:subjectId[/notes | /study/:materialId]`).
 *
 * Read from the pathname, not `useParams()`: these pages never read their params on the server, so
 * with Cache Components the build prerenders one shell per route and a host that serves it straight
 * from its CDN (Vercel does) hands every id the same shell, whose `useParams()` holds the build's
 * placeholder, not the id in the address bar. The pathname is always the real URL.
 */
export function parseRouteIds(pathname: string | null): RouteIds {
  const parts = (pathname ?? "").split("/").filter(Boolean).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  if (parts[0] !== "subjects" || !parts[1]) return {};
  const ids: RouteIds = { subjectId: parts[1] };
  if (parts[2] === "study" && parts[3]) ids.materialId = parts[3];
  return ids;
}

export function useRouteIds(): RouteIds {
  return parseRouteIds(usePathname());
}
