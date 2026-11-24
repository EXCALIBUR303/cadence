/**
 * The image slots (docs/v3/ARCHITECTURE.md A2). Each slot may have a light and a dark image in
 * `public/art/`. This list names only files that exist (tests/backdrops.test.ts checks), so a
 * missing file never becomes a broken image. To use a picture of your own:
 *
 *   1. put it in `public/art/` (WebP, at most 200 KB, e.g. `today-light.webp`)
 *   2. add one line below, e.g.   today: { light: "today-light.webp", dark: "today-dark.webp" },
 *
 * Nothing else changes. With no entry, the slot shows its engraving.
 */
export type BackdropSlot = "today" | "gate" | "orbit" | "blueprint" | "desk";

export type BackdropFiles = { light?: string; dark?: string };

export const BACKDROPS: Partial<Record<BackdropSlot, BackdropFiles>> = {};

/** The public URL of a listed file. */
export const backdropUrl = (file: string) => `/art/${file}`;
