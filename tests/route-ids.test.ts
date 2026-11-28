import { describe, expect, it } from "vitest";
import { parseRouteIds } from "@/lib/use-route-ids";

describe("parseRouteIds", () => {
  it("reads the subject and material ids from the real URL", () => {
    expect(parseRouteIds("/subjects/abc")).toEqual({ subjectId: "abc" });
    expect(parseRouteIds("/subjects/abc/notes")).toEqual({ subjectId: "abc" });
    expect(parseRouteIds("/subjects/abc/study/m1")).toEqual({ subjectId: "abc", materialId: "m1" });
    expect(parseRouteIds("/subjects/a%20b/")).toEqual({ subjectId: "a b" });
  });
  it("is empty off the subject routes", () => {
    expect(parseRouteIds("/subjects")).toEqual({});
    expect(parseRouteIds("/today")).toEqual({});
    expect(parseRouteIds(null)).toEqual({});
  });
});
