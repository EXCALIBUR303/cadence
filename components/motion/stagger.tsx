"use client";

import { motion, type HTMLMotionProps, type Variants } from "motion/react";
import { createContext, useContext, useEffect, useRef } from "react";
import { entranceDelay, springs } from "@/lib/motion";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/**
 * Lists arrive with the 40 ms stagger, capped at 8 items; anything past 8 lands with the 8th
 * (PLAN_V2_MOTION §3). Only the list's first arrival staggers: an item added later (a new
 * deadline, a new subject) comes in at once, without waiting for its index.
 *
 *   <StaggerList as="ul">{items.map((x, i) => <StaggerItem as="li" index={i} key={x.id}>…)}</StaggerList>
 *
 * Reduced motion: plain elements, nothing moves.
 */
const Fresh = createContext<{ current: boolean } | null>(null);

type Tag = "ul" | "ol" | "div";
type ItemTag = "li" | "div";

export function StaggerList({ as = "div", children, ...rest }: { as?: Tag; children: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
  const fresh = useRef(true);
  // children's animations start in their own effects, which run before this one
  useEffect(() => {
    fresh.current = false;
  }, []);
  const El = as;
  return (
    <Fresh.Provider value={fresh}>
      <El {...rest}>{children}</El>
    </Fresh.Provider>
  );
}

export function StaggerItem({ as = "div", index, ...rest }: { as?: ItemTag; index: number } & Omit<HTMLMotionProps<"div">, "ref">) {
  const fresh = useContext(Fresh);
  const allowed = useMotionAllowed();
  const variants: Variants = {
    hidden: { opacity: 0, y: 6 },
    // resolved when the animation starts (after commit), so reading the ref here is fine
    show: () => {
      const delay = fresh?.current !== false ? entranceDelay(index) : 0;
      return { opacity: 1, y: 0, transition: { y: { ...springs.settle, delay }, opacity: { duration: 0.2, delay } } };
    },
  };
  const M = (as === "li" ? motion.li : motion.div) as typeof motion.div;
  // reduced motion: initial={false} lands on "show" at once
  return <M initial={allowed ? "hidden" : false} animate="show" variants={variants} {...rest} />;
}
