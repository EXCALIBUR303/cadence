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

import { CHORD_MS, nextChord } from "@/lib/shortcuts";

describe("the go-to chords", () => {
  it("G then T / S / C / A / P / F goes to Today / Subjects / Schedule / Analytics / Pulse / Focus", () => {
    for (const [key, to] of [["t", "/today"], ["s", "/subjects"], ["c", "/schedule"], ["a", "/progress"], ["p", "/pulse"], ["f", "/focus"], ["T", "/today"]] as const) {
      const armed = nextChord(null, "g", 1000);
      expect(armed).toEqual({ armedAt: 1000 });
      expect(nextChord(armed.armedAt, key, 1000 + CHORD_MS)).toEqual({ armedAt: null, go: to });
    }
  });
  it("does nothing for T / S / C on their own, or after waiting too long", () => {
    expect(nextChord(null, "t", 5)).toEqual({ armedAt: null });
    expect(nextChord(1000, "t", 1000 + CHORD_MS + 1)).toEqual({ armedAt: null });
  });
  it("any other key disarms G", () => {
    expect(nextChord(1000, "x", 1100)).toEqual({ armedAt: null });
    expect(nextChord(nextChord(1000, "x", 1100).armedAt, "t", 1200)).toEqual({ armedAt: null });
  });
  it("? asks for the shortcuts sheet, armed or not", () => {
    expect(nextChord(null, "?", 1)).toEqual({ armedAt: null, help: true });
    expect(nextChord(1000, "?", 1100)).toEqual({ armedAt: null, help: true });
  });
  it("G pressed twice stays armed from the second press", () => {
    expect(nextChord(1000, "g", 1500)).toEqual({ armedAt: 1500 });
  });
});
