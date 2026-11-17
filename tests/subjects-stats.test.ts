import { describe, expect, it } from "vitest";
import { REVISION_LABEL, materialStats, nextRevisionState, syllabusSummary } from "@/lib/subjects/stats";

describe("subject stats", () => {
  it("counts revised / in-progress and reports coverage (null when empty)", () => {
    const m = (s: "none" | "in_progress" | "revised") => ({ revisionState: s });
    expect(materialStats([])).toEqual({ total: 0, revised: 0, inProgress: 0, coverage: null });
    expect(materialStats([m("revised"), m("revised"), m("in_progress"), m("none")])).toEqual({
      total: 4,
      revised: 2,
      inProgress: 1,
      coverage: 0.5,
    });
  });

  it("cycles revision state none → in progress → revised → none", () => {
    expect(nextRevisionState("none")).toBe("in_progress");
    expect(nextRevisionState("in_progress")).toBe("revised");
    expect(nextRevisionState("revised")).toBe("none");
    expect(REVISION_LABEL).toEqual({ none: "Not started", in_progress: "In progress", revised: "Revised" });
  });

  it("describes an exam's syllabus", () => {
    expect(syllabusSummary([], 6)).toBe("Whole subject");
    expect(syllabusSummary(["a", "b"], 6)).toBe("2 of 6 units");
    expect(syllabusSummary(["a"], 1)).toBe("1 of 1 unit");
  });
});
