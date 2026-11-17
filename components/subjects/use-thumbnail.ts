"use client";

import { useEffect, useState } from "react";
import { getRepositories } from "@/lib/repositories";

/**
 * Object URL for a material's page-1 thumbnail (read from IndexedDB), revoked on unmount.
 * `undefined` while loading, `null` when the material has no thumbnail.
 * `version` lets callers re-read after an upload finishes writing it.
 */
export function useThumbnail(materialId: string, version: number | string = 0): string | null | undefined {
  const [state, setState] = useState<{ key: string; url: string | null } | undefined>(undefined);
  const key = `${materialId}:${version}`;

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    getRepositories()
      .materials.getThumbnail(materialId)
      .then((blob) => {
        if (cancelled) return;
        url = blob ? URL.createObjectURL(blob) : null;
        setState({ key, url });
      })
      .catch(() => !cancelled && setState({ key, url: null }));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [materialId, key]);

  return state && state.key === key ? state.url : undefined;
}
