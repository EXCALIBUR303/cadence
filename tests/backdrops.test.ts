import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BACKDROPS, backdropUrl } from "@/lib/art/backdrops";

const ART = join(process.cwd(), "public", "art");

describe("the image slots", () => {
  it("lists only files that exist in public/art, none over 200 KB", () => {
    for (const [slot, files] of Object.entries(BACKDROPS)) {
      for (const file of Object.values(files ?? {})) {
        const path = join(ART, file as string);
        expect(existsSync(path), `${slot}: ${file} is listed but public/art/${file} does not exist`).toBe(true);
        expect(statSync(path).size, `${slot}: ${file} is over 200 KB`).toBeLessThanOrEqual(200 * 1024);
      }
    }
  });

  it("serves listed files from /art/", () => {
    expect(backdropUrl("today-light.webp")).toBe("/art/today-light.webp");
  });
});
