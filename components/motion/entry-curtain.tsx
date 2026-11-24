"use client";

import { iris } from "motion-plus/curtains";
import { useCurtains } from "motion-plus/react";
import { useRouter } from "next/navigation";
import { useCallback, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { easings } from "@/lib/motion";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/** Where the iris opens from: the pointer, in viewport pixels. */
export type CurtainOrigin = { x: number; y: number };

/** Cover (0.6 s, the big-move ease) and reveal (0.7 s, the arrival ease): about 1.3 s in all. */
const COVER = { duration: 0.6, ease: easings.inOut } as const;
const REVEAL = { duration: 0.7, ease: easings.outExpo } as const;

/**
 * The hand-over from a landing page to the app (docs/v3/ARCHITECTURE.md §2.3.4): a circle in the
 * desk colour grows out of the clicked control until it covers the screen, the route changes
 * underneath it, and it closes again once React has committed and painted the new page. The
 * route's own transition is switched off for this move (`routeMove` returns "none"), so only one
 * thing moves.
 *
 * Reduced motion (the OS setting or Cadence's own switch): a plain `router.push`, no curtain.
 *
 *   const { enter, pending } = useEntryCurtain();
 *   enter("/today", { x: e.clientX, y: e.clientY });
 */
export function useEntryCurtain() {
  const router = useRouter();
  const [curtains, pending] = useCurtains();
  const allowed = useMotionAllowed();

  const enter = useCallback(
    async (href: string, origin?: CurtainOrigin) => {
      if (!allowed) {
        router.push(href);
        return;
      }
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const from = origin ?? { x: w / 2, y: h / 2 };
      await curtains(() => router.push(href), {
        effect: iris({ origin: { x: from.x / w, y: from.y / h } }),
        transition: [COVER, REVEAL],
      });
    },
    [allowed, curtains, router],
  );

  return { enter, pending };
}

/**
 * A real link that plays the curtain on a plain click. Everything else (a modified click, a
 * middle click, a new tab, no JavaScript yet) is the browser's own, so it always works as a link.
 * A keyboard activation opens the iris from the middle of the control.
 */
export function EnterLink({ href, onClick, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { enter, pending } = useEntryCurtain();
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || rest.target === "_blank") return;
    e.preventDefault();
    if (pending) return;
    let origin: CurtainOrigin = { x: e.clientX, y: e.clientY };
    if (e.detail === 0) {
      const r = e.currentTarget.getBoundingClientRect();
      origin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    void enter(href, origin);
  };
  return (
    <a href={href} onClick={click} aria-busy={pending || undefined} {...rest}>
      {children}
    </a>
  );
}
