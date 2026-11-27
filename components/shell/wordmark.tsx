import Link from "next/link";
import { cx } from "@/lib/cx";

/** "Cadence." in Newsreader, with the full stop in the terracotta accent (the one ornament). */
export function Wordmark({ className = "", short = false }: { className?: string; short?: boolean }) {
  return (
    <Link href="/today" aria-label="Cadence, Today" className={cx("hit relative font-display leading-none tracking-tight", className)} style={{ fontWeight: 480 }}>
      <span aria-hidden>
        {short ? "C" : "Cadence"}
        <span style={{ color: "var(--accent-terracotta)" }}>.</span>
      </span>
    </Link>
  );
}
