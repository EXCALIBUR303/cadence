import { beforeEach, describe, expect, it, vi } from "vitest";
import { contourPaths } from "@/components/today/contour";
import { FOCUS_CLEAR_MS, applySubjectFocus, blurSubject, focusSubject, useSubjectFocus } from "@/lib/today/focus";

describe("contourPaths", () => {
  it("is deterministic: the same subject always gets the same terrain", () => {
    expect(contourPaths("thermo")).toEqual(contourPaths("thermo"));
    expect(contourPaths("thermo")).toBe(contourPaths("thermo")); // memoised, not just equal
  });
  it("differs between subjects", () => {
    expect(contourPaths("thermo")).not.toEqual(contourPaths("dsa"));
  });
  it("draws 12 to 24 closed, finite rings", () => {
    for (const id of ["a", "b", "thermo", "dsa", "x".repeat(40)]) {
      const paths = contourPaths(id);
      expect(paths.length).toBeGreaterThanOrEqual(12);
      expect(paths.length).toBeLessThanOrEqual(24);
      for (const d of paths) {
        expect(d.startsWith("M")).toBe(true);
        expect(d.endsWith("Z")).toBe(true);
        expect(d).not.toMatch(/NaN|Infinity/);
      }
    }
  });
});

describe("subject focus store", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useSubjectFocus.getState().clear();
  });

  it("holds the focused subject and its source", () => {
    focusSubject("thermo", "register");
    expect(useSubjectFocus.getState()).toMatchObject({ subjectId: "thermo", source: "register" });
  });

  it("clears shortly after leaving, but not if another linked item takes over first", () => {
    focusSubject("thermo", "register");
    blurSubject();
    vi.advanceTimersByTime(FOCUS_CLEAR_MS - 10);
    focusSubject("thermo", "ledger"); // pointer moved to a deadline of the same subject
    vi.advanceTimersByTime(FOCUS_CLEAR_MS * 2);
    expect(useSubjectFocus.getState()).toMatchObject({ subjectId: "thermo", source: "ledger" });
    blurSubject();
    vi.advanceTimersByTime(FOCUS_CLEAR_MS + 1);
    expect(useSubjectFocus.getState().subjectId).toBeNull();
  });
});

describe("applySubjectFocus (DOM half)", () => {
  const el = (subject?: string) => ({ dataset: subject ? ({ subject } as Record<string, string>) : ({} as Record<string, string>) });
  it("marks the root and flags linked / unlinked elements, then undoes it", () => {
    const kids = [el("thermo"), el("dsa"), el("thermo")];
    const root = { dataset: {} as Record<string, string>, querySelectorAll: () => kids };
    applySubjectFocus(root as unknown as HTMLElement, "thermo");
    expect(root.dataset.subjectFocus).toBe("thermo");
    expect(kids.map((k) => k.dataset.linked)).toEqual(["true", "false", "true"]);
    applySubjectFocus(root as unknown as HTMLElement, null);
    expect(root.dataset.subjectFocus).toBeUndefined();
    expect(kids.map((k) => k.dataset.linked)).toEqual([undefined, undefined, undefined]);
  });
});
