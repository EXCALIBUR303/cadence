import { cx } from "@/lib/cx";

/**
 * A loading placeholder in the exact shape of what will arrive (give it the final width and
 * height, so nothing shifts). Use only after ~300 ms; shorter waits show nothing.
 */
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden className={cx("skeleton", className)} style={style} />;
}
