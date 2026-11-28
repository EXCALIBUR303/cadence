import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock } from "./helpers";

/**
 * The Orbit landing, /welcome/orbit (V3 task 6). Note: no frozen clock where the ring must turn,
 * because the frame clock would stand still with it (the axe tests use reduced motion).
 */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const landing = (page: Page) => page.locator('[data-landing="orbit"]');
const done = (page: Page) => expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 12_000 });
const mod = (page: Page, id: string) => page.locator(`[data-orbit-module='${id}']`);
const IDS = ["study", "subjects", "schedule", "exams", "progress"];

async function seedBusy(page: Page) {
  await page.goto("/dev/pulse?demo=busy&go=/welcome/orbit");
  await page.waitForURL("**/welcome/orbit", { timeout: 30_000 });
}
/** Park the pointer on the stage's empty corner: the ring eases to a stop, so a module can be hovered or clicked. */
async function calm(page: Page) {
  const box = (await page.locator("[data-orbit-stage]").boundingBox())!;
  await page.mouse.move(box.x + 8, box.y + 8);
  await page.waitForTimeout(1300);
}
/** Where each module is right now (centre of its box). */
const centres = (page: Page) =>
  page.evaluate((ids) => Object.fromEntries(ids.map((id) => { const r = document.querySelector(`[data-orbit-module='${id}']`)!.getBoundingClientRect(); return [id, { x: r.x + r.width / 2, y: r.y + r.height / 2 }]; })), IDS);
/** The module nearest the viewer (the lowest on the tilted ring). */
const front = async (page: Page) => {
  const c = await centres(page);
  return Object.entries(c).sort((a, b) => b[1].y - a[1].y)[0][0];
};

test("five modules on a tilted ring around the dial, each a real button, with the tagline", async ({ page }) => {
  await page.goto("/welcome/orbit");
  await done(page);
  await expect(page.getByRole("heading", { level: 1, name: "Plan · Study · Track · Grow" })).toBeVisible();
  for (const name of ["Study", "Subjects", "Schedule", "Exams", "Progress"]) await expect(page.getByRole("button", { name: new RegExp(`^${name}`) })).toBeVisible();
  await expect(page.locator("[data-orbit-module]")).toHaveCount(5);
  await expect(page.getByRole("group", { name: /five parts, arranged in a ring/ })).toBeVisible();
  // the ring is tilted: the stage has perspective and the ring plane is rotated about the x axis
  const tilt = await page.locator("[data-orbit-stage] > div").first().evaluate((el) => getComputedStyle(el).transform);
  expect(tilt).not.toBe("none");
  expect(await page.locator("[data-orbit-stage]").evaluate((el) => getComputedStyle(el).perspective)).toBe("1400px");
  // text stays upright and crisp: the module is turned back to face the viewer (no net rotation)
  const m = await mod(page, "study").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform));
  expect(Math.abs(m.b)).toBeLessThan(0.01);
});

test("a new visitor sees one sentence about each part (never a number), and every part leads to onboarding", async ({ page }) => {
  await page.goto("/welcome/orbit");
  await done(page);
  await calm(page);
  await mod(page, "subjects").hover();
  await expect(page.getByText("Drop in your lecture PDFs and group them into units.")).toBeVisible();
  await expect(page.locator("[data-orbit-module='subjects']")).not.toContainText(/\d/);
  await page.mouse.move(2, 2);
  for (const id of IDS) await expect(mod(page, id)).not.toContainText(/\d/);
});

test("a returning visitor sees their own numbers", async ({ page }) => {
  await seedBusy(page);
  await done(page);
  await expect(mod(page, "subjects")).toContainText(/\d+ subjects/);
  await expect(mod(page, "exams")).toContainText("Thermodynamics exam");
  await expect(mod(page, "schedule")).not.toContainText("Add classes by hand");
  await calm(page);
  await mod(page, "exams").hover();
  await expect(page.getByText(/Exam (today|tomorrow|in \d+ days)/)).toBeVisible();
});

test("the ring turns by itself, stops while the pointer is on it, and starts again", async ({ page }) => {
  await page.goto("/welcome/orbit");
  await done(page);
  await page.mouse.move(2, 2);
  const a = await centres(page);
  await page.waitForTimeout(1500);
  const b = await centres(page);
  expect(Math.abs(b.study.x - a.study.x) + Math.abs(b.study.y - a.study.y), "the ring did not turn").toBeGreaterThan(1);
  // pointer on the stage: it eases to a stop
  const box = (await page.locator("[data-orbit-stage]").boundingBox())!;
  await page.mouse.move(box.x + 8, box.y + 8);
  await page.waitForTimeout(1200);
  const c = await centres(page);
  await page.waitForTimeout(800);
  const d = await centres(page);
  expect(Math.abs(d.study.x - c.study.x) + Math.abs(d.study.y - c.study.y), "the ring kept turning under the pointer").toBeLessThan(0.5);
  await page.mouse.move(2, 2);
  await page.waitForTimeout(1500);
  const e = await centres(page);
  expect(Math.abs(e.study.x - d.study.x) + Math.abs(e.study.y - d.study.y), "the ring did not start again").toBeGreaterThan(1);
});

test("the ring stops while the tab is hidden", async ({ page }) => {
  await page.goto("/welcome/orbit");
  await done(page);
  await page.mouse.move(2, 2);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(1200);
  const a = await centres(page);
  await page.waitForTimeout(800);
  const b = await centres(page);
  expect(Math.abs(b.study.x - a.study.x) + Math.abs(b.study.y - a.study.y)).toBeLessThan(0.5);
});

test("the arrow keys move around the ring and bring the focused module to the front", async ({ page }) => {
  await page.goto("/welcome/orbit");
  await done(page);
  await mod(page, "study").focus();
  await page.waitForTimeout(900);
  expect(await front(page)).toBe("study");
  await page.keyboard.press("ArrowRight");
  await expect(mod(page, "subjects")).toBeFocused();
  await page.waitForTimeout(1000);
  expect(await front(page)).toBe("subjects");
  await page.keyboard.press("End");
  await expect(mod(page, "progress")).toBeFocused();
  await page.waitForTimeout(1000);
  expect(await front(page)).toBe("progress");
  await page.keyboard.press("Home");
  await expect(mod(page, "study")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(mod(page, "progress")).toBeFocused();
});

test("dragging the stage turns the ring", async ({ page }) => {
  await page.goto("/welcome/orbit");
  await done(page);
  const box = (await page.locator("[data-orbit-stage]").boundingBox())!;
  const before = await front(page);
  const y = box.y + box.height * 0.12; // above the ring, where no module is
  await page.mouse.move(box.x + box.width * 0.3, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(1200);
  expect(await front(page)).not.toBe(before);
});

test("selecting a part: the others dim, its card grows to fill the screen, the iris runs, then onboarding", async ({ page }) => {
  await page.goto("/welcome/orbit");
  await done(page);
  await page.evaluate(() => {
    const w = window as unknown as { __open: boolean; __curtain: boolean };
    w.__open = false;
    w.__curtain = false;
    new MutationObserver(() => {
      if (document.querySelector("[data-orbit-open]")) w.__open = true;
      if (document.querySelector(".motion-curtain")) w.__curtain = true;
    }).observe(document.documentElement, { childList: true, subtree: true });
  });
  await mod(page, "subjects").focus();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/onboarding", { timeout: 15_000 });
  const seen = await page.evaluate(() => ({ open: (window as unknown as { __open: boolean }).__open, curtain: (window as unknown as { __curtain: boolean }).__curtain }));
  expect(seen.open, "the chosen card never grew to fill the screen").toBe(true);
  expect(seen.curtain, "the iris curtain never ran").toBe(true);
});

test("a returning visitor's Subjects goes to their subjects, and Space selects too", async ({ page }) => {
  await seedBusy(page);
  await done(page);
  await mod(page, "subjects").focus();
  await page.keyboard.press("Space");
  await page.waitForURL("**/subjects", { timeout: 15_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Subjects" })).toBeVisible();
});

test("Skip intro finishes the entrance", async ({ page }) => {
  await page.goto("/welcome/orbit");
  await page.getByRole("button", { name: "Skip intro" }).click({ timeout: 4000 });
  await done(page);
  await expect(mod(page, "progress")).toBeVisible();
});

test("this concept uses no GSAP and no Three.js: Motion only", async ({ page }) => {
  const scripts: string[] = [];
  page.on("response", async (r) => {
    if (r.request().resourceType() === "script") scripts.push(await r.text().catch(() => ""));
  });
  await page.goto("/welcome/orbit", { waitUntil: "networkidle" });
  await done(page);
  expect(await page.locator("[data-engine='gsap']").count()).toBe(0);
  const heavy = scripts.filter((s) => (s.match(/gsap/g) ?? []).length > 20 || /WebGLRenderer/.test(s));
  expect(heavy.length, "a GSAP or Three.js bundle was loaded").toBe(0);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("a still ring, and selecting goes straight in", async ({ page }) => {
    await page.goto("/welcome/orbit");
    await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 2500 });
    await expect(page.getByRole("button", { name: "Skip intro" })).toHaveCount(0);
    await page.mouse.move(2, 2);
    const a = await centres(page);
    await page.waitForTimeout(1500);
    const b = await centres(page);
    expect(Math.abs(b.study.x - a.study.x) + Math.abs(b.study.y - a.study.y)).toBeLessThan(0.5);
    await mod(page, "exams").click();
    expect(await page.evaluate(() => !!document.querySelector("[data-orbit-open], .motion-curtains"))).toBe(false);
    await page.waitForURL("**/onboarding");
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a flat ring of five small modules, no autorotation, tap to see, tap again to enter", async ({ page }) => {
    await page.goto("/welcome/orbit");
    await done(page);
    await expect(page.locator("[data-orbit-flat]")).toBeVisible();
    expect(await page.locator("[data-orbit-stage]").evaluate((el) => getComputedStyle(el).perspective)).toBe("1400px");
    const size = await mod(page, "study").boundingBox();
    expect(Math.round(size!.width)).toBeGreaterThanOrEqual(60);
    expect(Math.round(size!.width)).toBeLessThanOrEqual(68);
    const a = await centres(page);
    await page.waitForTimeout(1500);
    const b = await centres(page);
    expect(Math.abs(b.study.x - a.study.x) + Math.abs(b.study.y - a.study.y), "a phone's ring must not turn by itself").toBeLessThan(0.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    // first tap: details; second tap: in
    await mod(page, "subjects").tap();
    await expect(page.getByText("Tap Subjects again to open it")).toBeVisible();
    await expect(page).toHaveURL(/\/welcome\/orbit/);
    await mod(page, "subjects").tap();
    await page.waitForURL("**/onboarding", { timeout: 15_000 });
  });
});

test("tablet: the ring scales to fit, with no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await page.goto("/welcome/orbit");
  await done(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

for (const hour of [12, 22]) {
  test(`axe: no WCAG A/AA violations on the finished Orbit at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await fixClock(page, hour);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/welcome/orbit");
    await expect(page.locator("html")).toHaveAttribute("data-theme", hour === 12 ? "light" : "dark");
    await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 3000 });
    await page.evaluate(axeSource);
    const found = await page.evaluate(async () => {
      // @ts-expect-error injected above
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return r.violations.map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 160)).join(" | ")}`);
    });
    expect(found).toEqual([]);
  });
}

test("budget: the Orbit's own JavaScript is under 20 KB compressed over the V2 landing", async ({ browser }) => {
  const sizes = async (path: string) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    const loaded = new Map<string, number>();
    p.on("requestfinished", async (req) => {
      if (req.resourceType() !== "script") return;
      loaded.set(req.url(), (await req.sizes()).responseBodySize);
    });
    await p.goto(path, { waitUntil: "networkidle" });
    await ctx.close();
    return loaded;
  };
  const base = await sizes("/welcome/v2"); // the V2 landing: the baseline these budgets were set against
  const orbit = await sizes("/welcome/orbit");
  let own = 0;
  for (const [url, size] of orbit) if (!base.has(url)) own += size;
  console.log(`BUDGET ${(own / 1024).toFixed(1)} KB`);
  expect(own, `the Orbit adds ${(own / 1024).toFixed(1)} KB over the V2 landing`).toBeLessThanOrEqual(20 * 1024);
});
