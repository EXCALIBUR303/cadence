import { describe, expect, it } from "vitest";
import { isPlainKey, isTypingTarget } from "@/lib/shortcuts";

// The typing guard needs a real DOM; it is exercised end to end in e2e/today.spec.ts.
describe("shortcut guards", () => {
  it("treats modifier chords and IME composition as not plain", () => {
    const base = { metaKey: false, ctrlKey: false, altKey: false, isComposing: false };
    expect(isPlainKey(base as KeyboardEvent)).toBe(true);
    for (const k of ["metaKey", "ctrlKey", "altKey", "isComposing"]) expect(isPlainKey({ ...base, [k]: true } as KeyboardEvent)).toBe(false);
  });
  it("is false for a missing target", () => expect(isTypingTarget(null)).toBe(false));
});
