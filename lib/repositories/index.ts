import { CadenceDB } from "@/lib/db/schema";
import { createRepositories, type Repositories } from "./create";

export { createRepositories };
export type { Repositories };
export type * from "@/lib/db/types";

let instance: Repositories | undefined;

/**
 * App-wide repositories backed by IndexedDB. Client-only: call from effects,
 * event handlers or live-query hooks, never during server render.
 */
export function getRepositories(): Repositories {
  if (typeof indexedDB === "undefined") {
    throw new Error("Repositories are client-only (IndexedDB is unavailable here).");
  }
  if (!instance) {
    instance = createRepositories(new CadenceDB());
    // Dev-only handle so verification scripts can change data while a page is open.
    if (process.env.NODE_ENV !== "production") (globalThis as { __cadenceRepos?: Repositories }).__cadenceRepos = instance;
  }
  return instance;
}

/**
 * A separate, throwaway database — for dev smoke tests and previews that must
 * not touch the user's real data. Call `dispose()` to delete it.
 */
export function createThrowawayRepositories(name = `cadence-throwaway-${Date.now()}`): {
  repos: Repositories;
  dispose: () => Promise<void>;
} {
  const db = new CadenceDB(name);
  return {
    repos: createRepositories(db),
    dispose: async () => {
      db.close();
      await CadenceDB.delete(name);
    },
  };
}

/**
 * Ask the browser not to evict our data (blueprint risk #2). Safe to call repeatedly.
 * Returns true if storage is (now) persistent.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
