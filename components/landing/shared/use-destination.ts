"use client";

import { useEffect, useState } from "react";
import { enterHref, readHasUser } from "@/lib/landing/destination";
import { getRepositories } from "@/lib/repositories";

/**
 * Where Enter goes for this visitor. `ready` is false until the browser has answered, and `href`
 * is onboarding until then (the safe place for a new device); a returning device switches to
 * Today the moment it is known.
 */
export function useDestination() {
  const [hasUser, setHasUser] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void readHasUser(getRepositories).then((v) => live && setHasUser(v));
    return () => {
      live = false;
    };
  }, []);
  return { ready: hasUser !== null, hasUser: !!hasUser, href: enterHref(!!hasUser) };
}
