"use client";

import { useEffect, useRef, useState } from "react";
import { getRepositories, type Repositories } from "./index";

/**
 * Last value of each keyed live query, kept for the life of the tab. A component
 * that remounts (client navigation) or that another screen "hands off" to renders
 * its previous data immediately instead of flashing empty. Client-only: never read
 * during server render, and empty on first page load, so it can't cause hydration
 * mismatches.
 */
const cache = new Map<string, unknown>();

/** Seed a keyed live query before the component that reads it mounts (e.g. onboarding → Today). */
export function primeLiveQuery<T>(cacheKey: string, value: T): void {
  cache.set(cacheKey, value);
}

/**
 * Subscribe a component to repository data. `query` receives the repositories and
 * may read as many tables as it likes; the result updates whenever any of them change.
 * Returns `undefined` until the first result (and during server render), unless a
 * `cacheKey` has a remembered value.
 */
export function useLiveQuery<T>(
  query: (repos: Repositories) => Promise<T> | T,
  deps: unknown[] = [],
  options: { cacheKey?: string } = {},
): T | undefined {
  const { cacheKey } = options;
  const [value, setValue] = useState<T | undefined>(() =>
    cacheKey && typeof window !== "undefined" ? (cache.get(cacheKey) as T | undefined) : undefined,
  );
  const queryRef = useRef(query);
  useEffect(() => {
    queryRef.current = query; // always run the latest closure
  });

  useEffect(() => {
    let repos: Repositories;
    try {
      repos = getRepositories();
    } catch {
      return; // no IndexedDB (SSR / locked-down browser): stay undefined
    }
    const sub = repos.live(() => queryRef.current(repos)).subscribe({
      next: (v) => {
        if (cacheKey) cache.set(cacheKey, v);
        setValue(v);
      },
      error: (e) => console.error("[cadence] live query failed", e),
    });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey, ...deps]);

  return value;
}
