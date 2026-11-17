import type { PresentationContext } from "@/lib/schedule/reminders";

/**
 * Which presentation context a route belongs to (blueprint §B4). Study Mode lives
 * under /subjects/<id>/study/<materialId>; everything else under /subjects is "subjects".
 */
export function contextForPath(pathname: string): PresentationContext {
  if (/^\/subjects\/[^/]+\/study(\/|$)/.test(pathname)) return "study";
  if (pathname === "/subjects" || pathname.startsWith("/subjects/")) return "subjects";
  if (pathname === "/schedule" || pathname.startsWith("/schedule/")) return "schedule";
  return "today";
}
