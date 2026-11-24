/**
 * Where a visit goes, decided once and used by the root gate, every landing concept's Enter
 * button and the gallery. Pure, so the rule is unit-tested; the only impure part is asking the
 * repositories whether this browser already has a semester.
 *
 *   `/`            → Today for a device with a semester, the landing page for a new one
 *   Enter / Start  → Today for a device with a semester, onboarding for a new one
 */
export type EnterHref = "/today" | "/onboarding";
export type RootHref = "/today" | "/welcome";

export function enterHref(hasUser: boolean): EnterHref {
  return hasUser ? "/today" : "/onboarding";
}

export function rootHref(hasUser: boolean): RootHref {
  return hasUser ? "/today" : "/welcome";
}

/** The bit of the repositories this needs (so a test can pass a stand-in). */
export type UserSource = { users: { current(): Promise<unknown> } };

/**
 * Does this browser already have a semester? False when it cannot tell (no IndexedDB, a private
 * window): onboarding explains storage is unavailable, so a new visitor is never sent to Today.
 */
export async function readHasUser(get: () => UserSource): Promise<boolean> {
  try {
    return !!(await get().users.current());
  } catch {
    return false;
  }
}
