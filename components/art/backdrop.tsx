"use client";

import { useState } from "react";
import { BACKDROPS, backdropUrl, type BackdropSlot } from "@/lib/art/backdrops";
import { cx } from "@/lib/cx";
import { Arch } from "./arch";
import { Colonnade } from "./colonnade";
import { DraftingGrid } from "./drafting-grid";

/**
 * The image slot (A2). A named place that shows a picture of Sid's own if one is listed in
 * `lib/art/backdrops.ts`, and the slot's engraving otherwise. It is decoration: `aria-hidden`,
 * never behind a text column, masked into the paper at its left edge, capped at 0.35 opacity in
 * the light theme and 0.22 in the dark one, loaded with low priority and faded in once it has
 * arrived. Nothing is generated or fetched at run time.
 *
 * Engravings: the arch and colonnade for `today` and `gate`, the drafting grid for `blueprint`.
 * `desk` and `orbit` have none (the Desk's scene already draws its own lamp and books), so those
 * slots show only an image of your own, if you list one.
 *
 * The parent must be `position: relative`; the backdrop fills its right half.
 */
function Engraving({ slot }: { slot: BackdropSlot }) {
  switch (slot) {
    case "today":
    case "gate":
      return (
        <div className="absolute inset-y-0 right-0 flex w-full items-end justify-end gap-[4%] pr-[4%] text-stone">
          <Colonnade className="h-[52%] max-h-72 w-auto opacity-70" />
          <Arch className="h-[88%] max-h-[26rem] w-auto" />
        </div>
      );
    case "blueprint":
      return (
        <div className="absolute inset-0 text-stone opacity-80 [mask-image:radial-gradient(ellipse_at_100%_50%,#000_0%,transparent_72%)]">
          <DraftingGrid width={600} height={400} minor={8} major={40} preserveAspectRatio="xMaxYMid slice" className="size-full" />
        </div>
      );
    default:
      return null;
  }
}

export function Backdrop({ slot, className }: { slot: BackdropSlot; className?: string }) {
  const files = BACKDROPS[slot];
  const [loaded, setLoaded] = useState({ light: false, dark: false });
  const has = !!(files?.light || files?.dark);
  return (
    <div
      aria-hidden
      data-backdrop={slot}
      data-backdrop-source={has ? "image" : "engraving"}
      className={cx("backdrop pointer-events-none absolute inset-y-0 right-0 w-1/2 overflow-hidden", className)}
    >
      {has ? (
        (["light", "dark"] as const).map((theme) => {
          const file = files?.[theme] ?? files?.light ?? files?.dark;
          return (
            // eslint-disable-next-line @next/next/no-img-element -- a local static file that the owner chose; sized by the slot
            <img
              key={theme}
              src={backdropUrl(file as string)}
              alt=""
              fetchPriority="low"
              decoding="async"
              draggable={false}
              onLoad={() => setLoaded((l) => ({ ...l, [theme]: true }))}
              data-theme-image={theme}
              className="backdrop-img absolute inset-0 size-full object-cover"
              style={{ opacity: loaded[theme] ? undefined : 0 }}
            />
          );
        })
      ) : (
        <Engraving slot={slot} />
      )}
    </div>
  );
}
