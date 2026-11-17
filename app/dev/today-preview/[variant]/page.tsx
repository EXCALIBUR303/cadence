import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TodayPreview } from "@/components/today-preview/today-preview";

export const metadata: Metadata = {
  title: "Today preview — Cadence dev",
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return [{ variant: "before" }, { variant: "after" }];
}

async function Variant({ params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  if (variant !== "before" && variant !== "after") notFound();
  return <TodayPreview variant={variant} />;
}

/** Hidden dev route: the blueprint's Today screen, before vs after Motion+. */
export default function Page({ params }: { params: Promise<{ variant: string }> }) {
  return (
    <Suspense fallback={null}>
      <Variant params={params} />
    </Suspense>
  );
}
