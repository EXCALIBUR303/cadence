import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CadenceDB } from "@/lib/db/schema";
import { completedBlock, completionMessage, resetBlock, trackFor } from "@/lib/focus-session";
import { createRepositories, type Repositories } from "@/lib/repositories/create";
import { FOCUS_MIN, startFocus, pause, IDLE } from "@/lib/study/focus-timer";

let repos: Repositories;
let n = 0;
vi.mock("@/lib/repositories", () => ({ getRepositories: () => repos }));

const T0 = 1_000_000_000_000;
const MIN = 60_000;

describe("focus-session rules", () => {
  it("a finished block is a completed 25-minute row against what was chosen", () => {
    expect(completedBlock("a", T0, T0 + 25 * MIN, { subjectId: "s", materialId: "m" })).toEqual({ id: "a", startedAt: T0, endedAt: T0 + 25 * MIN, minutes: 25, completed: true, subjectId: "s", materialId: "m" });
    expect(completedBlock("a", T0, T0 + 25 * MIN, {})).not.toHaveProperty("subjectId");
  });

  it("a block reset part-way keeps its whole minutes as stopped early, and under a minute is nothing", () => {
    const running = startFocus(IDLE, T0);
    expect(resetBlock("r", T0, running, T0 + 40_000, {})).toBeUndefined();
    expect(resetBlock("r", T0, running, T0 + 10 * MIN + 30_000, { subjectId: "s" })).toMatchObject({ minutes: 10, completed: false, endedAt: T0 + 10 * MIN + 30_000, subjectId: "s" });
    const paused = pause(running, T0 + 7 * MIN);
    expect(resetBlock("r", T0, paused, T0 + 99 * MIN, {})).toMatchObject({ minutes: 7, completed: false });
    expect(resetBlock("r", T0, IDLE, T0, {})).toBeUndefined();
  });

  it("the track counts blocks in rounds of four, and a new round starts empty", () => {
    expect(trackFor(0, "idle")).toEqual({ done: 0, round: 1, total: 4 });
    expect(trackFor(2, "break")).toMatchObject({ done: 2, round: 1 });
    expect(trackFor(4, "break")).toMatchObject({ done: 4, round: 1 });
    expect(trackFor(4, "idle")).toMatchObject({ done: 4 });
    expect(trackFor(4, "focus")).toMatchObject({ done: 0, round: 2 });
    expect(trackFor(5, "break")).toMatchObject({ done: 1, round: 2 });
  });

  it("says which block is done and offers a break", () => {
    expect(completionMessage(2)).toBe("Block 2 of 4 done. Take five.");
    expect(completionMessage(4)).toMatch(/full set/);
    expect(FOCUS_MIN).toBe(25);
  });
});

describe("the shared focus timer", () => {
  beforeEach(async () => {
    repos = createRepositories(new CadenceDB(`cadence-focus-store-${++n}`));
    const { useFocus } = await import("@/lib/focus");
    useFocus.setState({ timer: IDLE, active: false, now: 0, target: {}, blockStartedAt: undefined, completedAt: undefined });
  });
  const flush = () => new Promise((r) => setTimeout(r, 20));

  it("start, pause and resume move it, and hold nudges while a block is in progress", async () => {
    const { useFocus } = await import("@/lib/focus");
    const s = () => useFocus.getState();
    s().start(T0);
    expect(s().timer.phase).toBe("focus");
    expect(s().active).toBe(true);
    s().pause(T0 + 5 * MIN);
    expect(s().timer).toMatchObject({ phase: "paused", remainingMs: 20 * MIN });
    expect(s().active).toBe(true);
    s().resume(T0 + 30 * MIN);
    expect(s().timer).toMatchObject({ phase: "focus", endsAt: T0 + 50 * MIN });
  });

  it("a finished block rolls into a break and writes one completed row against the target", async () => {
    const { useFocus } = await import("@/lib/focus");
    const s = () => useFocus.getState();
    s().start(T0, { subjectId: "sub", materialId: "mat" });
    s().tick(T0 + 24 * MIN);
    expect(repos && (await repos.focusLog.listAll())).toHaveLength(0);
    s().tick(T0 + 25 * MIN + 2000);
    await flush();
    expect(s().timer).toMatchObject({ phase: "break", blocks: 1 });
    expect(s().active).toBe(false);
    expect(s().completedAt).toBe(T0 + 25 * MIN);
    const rows = await repos.focusLog.listAll();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ completed: true, minutes: 25, startedAt: T0, endedAt: T0 + 25 * MIN, subjectId: "sub", materialId: "mat" });
    s().tick(T0 + 31 * MIN);
    expect(s().timer.phase).toBe("idle");
    await flush();
    expect(await repos.focusLog.listAll()).toHaveLength(1);
  });

  it("Reset logs what ran (if a minute or more) as stopped early, and goes back to idle at 25:00", async () => {
    const { useFocus } = await import("@/lib/focus");
    const s = () => useFocus.getState();
    s().start(T0);
    s().reset(T0 + 12 * MIN);
    await flush();
    expect(s().timer.phase).toBe("idle");
    const rows = await repos.focusLog.listAll();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ completed: false, minutes: 12 });
    s().start(T0 + 40 * MIN);
    s().reset(T0 + 40 * MIN + 20_000);
    await flush();
    expect(await repos.focusLog.listAll()).toHaveLength(1); // 20 seconds is not worth a row
  });

  it("Skip break ends it without a row, and a second block adds to the count", async () => {
    const { useFocus } = await import("@/lib/focus");
    const s = () => useFocus.getState();
    s().start(T0);
    s().tick(T0 + 26 * MIN);
    s().endBreak(T0 + 27 * MIN);
    expect(s().timer).toMatchObject({ phase: "idle", blocks: 1 });
    s().start(T0 + 28 * MIN);
    s().tick(T0 + 54 * MIN);
    await flush();
    expect(s().timer.blocks).toBe(2);
    expect(await repos.focusLog.listAll()).toHaveLength(2);
  });
});
