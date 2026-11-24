"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Scales a fixed-size design stage to the width it is given (never above 1), measured before the
 * first paint and kept in step with the container. The Blueprint's sheet and the Desk's scene are
 * drawn at one size so their parts can never drift apart, and scaled as a whole.
 */
export function useStageScale(designW: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setScale(Math.min(1, el.clientWidth / designW));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [designW]);
  return { ref, scale };
}
