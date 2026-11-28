import { describe, expect, it } from "vitest";
import { safeAppPath } from "@/lib/dev/safe-path";

describe("safeAppPath (the dev page's ?go=)", () => {
  it("keeps paths on this site, with their query and hash", () => {
    expect(safeAppPath("/today")).toBe("/today");
    expect(safeAppPath("/progress")).toBe("/progress");
    expect(safeAppPath("/welcome/gate?gate=poster")).toBe("/welcome/gate?gate=poster");
    expect(safeAppPath("/schedule?tab=calendar#x")).toBe("/schedule?tab=calendar#x");
  });

  it("falls back for anything that could leave the site", () => {
    for (const bad of [
      "https://example.com",
      "http://example.com/today",
      "//example.com",
      "/\\example.com",
      "javascript:alert(1)",
      "\t//example.com",
      "/\t/example.com",
      "/\n/example.com",
      "today",
      "",
    ]) {
      expect(safeAppPath(bad), bad).toBe("/today");
    }
  });

  it("falls back when there is no value, to the fallback given", () => {
    expect(safeAppPath(null)).toBe("/today");
    expect(safeAppPath(undefined, "/subjects")).toBe("/subjects");
  });
});
