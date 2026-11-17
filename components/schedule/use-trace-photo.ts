"use client";

import { useEffect, useState } from "react";
import { getRepositories } from "@/lib/repositories";
import { useLiveQuery } from "@/lib/repositories/react";

export interface TracePhotoUrl {
  url: string;
  /** height / width */
  aspect: number;
}

/**
 * The semester's timetable photo as an object URL (revoked on change/unmount) plus its
 * aspect ratio. `null` when there is none. Re-reads whenever the stored photo changes:
 * the live query watches the blobs table through `photoVersion`.
 */
export function useTracePhoto(semesterId: string): TracePhotoUrl | null {
  const version = useLiveQuery(async (r) => {
    const blob = await r.semesters.getTracePhoto(semesterId);
    return blob ? `${blob.size}:${blob.type}` : "none";
  }, [semesterId]);
  const [state, setState] = useState<{ key: string; value: TracePhotoUrl | null } | null>(null);

  useEffect(() => {
    if (version === undefined) return;
    let cancelled = false;
    let url: string | null = null;
    void (async () => {
      const blob = await getRepositories().semesters.getTracePhoto(semesterId);
      if (cancelled) return;
      if (!blob) return setState({ key: `${semesterId}:${version}`, value: null });
      url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        if (!cancelled) setState({ key: `${semesterId}:${version}`, value: { url: url!, aspect: img.naturalHeight / Math.max(1, img.naturalWidth) } });
      };
      img.onerror = () => !cancelled && setState({ key: `${semesterId}:${version}`, value: null });
      img.src = url;
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [semesterId, version]);

  return state && version !== undefined && state.key === `${semesterId}:${version}` ? state.value : null;
}
