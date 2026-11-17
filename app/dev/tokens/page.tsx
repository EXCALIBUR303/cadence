import type { Metadata } from "next";
import { TokensDemo } from "@/components/dev/tokens-demo";

export const metadata: Metadata = {
  title: "Tokens — Cadence dev",
  robots: { index: false, follow: false },
};

/** Hidden, unlinked page: every design token and motion preset in one place. */
export default function TokensPage() {
  return <TokensDemo />;
}
