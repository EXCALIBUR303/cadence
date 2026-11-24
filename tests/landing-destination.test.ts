import { describe, expect, it } from "vitest";
import { enterHref, readHasUser, rootHref } from "@/lib/landing/destination";

describe("where a visit goes", () => {
  it("Enter opens Today for a device with a semester and onboarding for a new one", () => {
    expect(enterHref(true)).toBe("/today");
    expect(enterHref(false)).toBe("/onboarding");
  });

  it("the root gate sends a new device to the landing page and a returning one to Today", () => {
    expect(rootHref(true)).toBe("/today");
    expect(rootHref(false)).toBe("/welcome");
  });

  it("reads the user from the repositories", async () => {
    expect(await readHasUser(() => ({ users: { current: async () => ({ id: "u1" }) } }))).toBe(true);
    expect(await readHasUser(() => ({ users: { current: async () => undefined } }))).toBe(false);
    expect(await readHasUser(() => ({ users: { current: async () => null } }))).toBe(false);
  });

  it("treats storage that cannot be read as a new device, however it fails", async () => {
    expect(await readHasUser(() => ({ users: { current: async () => Promise.reject(new Error("no IndexedDB")) } }))).toBe(false);
    expect(
      await readHasUser(() => {
        throw new Error("repositories unavailable");
      }),
    ).toBe(false);
  });
});
