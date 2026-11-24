import { expect, test, type Page } from "@playwright/test";
import { fixClock, specHour } from "./helpers";

/**
 * Stage 3M (PLAN_V2_MOTION §3, §6): page transitions, the surfaces' motion, the background layer.
 * The route animations run on view-transition snapshots through Element.animate, so the page
 * logs every such call; that tells us which way each navigation moved without timing frames.
 */
type Logged = { pe: string; k: string };

async function seed(page: Page, reduced = false) {
  await fixClock(page, specHour);
  await page.addInitScript((r) => {
    sessionStorage.setItem("cadence:entrance-played", "1");
    if (!localStorage.getItem("cadence:prefs")) localStorage.setItem("cadence:prefs", JSON.stringify({ mode: "light", reducedMotion: r, accent: "iris" }));
    const w = window as unknown as { __vt: Logged[] };
    w.__vt = [];
    const orig = Element.prototype.animate;
    Element.prototype.animate = function (k: Keyframe[] | PropertyIndexedKeyframes | null, o?: number | KeyframeAnimationOptions) {
      const pe = typeof o === "object" ? String(o.pseudoElement ?? "") : "";
      if (pe.startsWith("::view-transition-old") || pe.startsWith("::view-transition-new")) w.__vt.push({ pe, k: JSON.stringify(k) });
      return orig.call(this, k, o);
    };
  }, reduced);
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
  await expect(page.getByText("Seeded: 8 subjects · 3 exams")).toBeVisible();
}

const move = (page: Page) => page.locator("html");
/** Route animations logged since the last call. */
async function takeLog(page: Page): Promise<Logged[]> {
  return page.evaluate(() => {
    const w = window as unknown as { __vt: Logged[] };
    const out = w.__vt;
    w.__vt = [];
    return out;
  });
}

test("page transitions: deeper slides in from the right, back from the left, tabs crossfade; the header stays", async ({ page }) => {
  await seed(page);
  await page.goto("/subjects");
  await expect(page.locator("ul li a").first()).toBeVisible();
  await page.waitForTimeout(500); // the grid's arrival stagger
  await takeLog(page);

  await page.locator("ul li a").first().click();
  await page.waitForURL(/\/subjects\/[^/]+$/);
  await expect(move(page)).toHaveAttribute("data-route-move", "deeper");
  await expect.poll(async () => (await takeLog(page)).map((l) => l.k).join("|")).toContain("translateX(24px)");

  await page.getByRole("link", { name: "← Subjects" }).click();
  await page.waitForURL(/\/subjects$/);
  await expect(move(page)).toHaveAttribute("data-route-move", "back");
  await expect.poll(async () => (await takeLog(page)).map((l) => l.k).join("|")).toContain("translateX(-24px)");

  await page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Schedule" }).click();
  await page.waitForURL(/\/schedule$/);
  await expect(move(page)).toHaveAttribute("data-route-move", "side");
  await expect.poll(async () => (await takeLog(page)).map((l) => l.k).join("|")).toContain("translateY(8px)");

  // the shell's frame is named so pages slide under it, not with it
  expect(await page.locator(".shell-header").evaluate((e) => getComputedStyle(e).viewTransitionName)).toBe("shell-header");
});

test("Study: the page dims to plain paper, then Study fades up; leaving reverses it", async ({ page }) => {
  await seed(page);
  await page.goto("/subjects");
  await page.locator("ul li a").first().click();
  await page.waitForURL(/\/subjects\/[^/]+$/);
  // the desk has its dot lattice
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundImage)).toContain("radial-gradient");
  await takeLog(page);

  await page.getByRole("link", { name: /^Open / }).first().click();
  await page.waitForURL(/\/study\//);
  await expect(move(page)).toHaveAttribute("data-route-move", "study-in");
  await expect(move(page)).toHaveAttribute("data-study", "");
  // no dots, no grain in Study Mode (rule 4), and no slide: opacity only
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundImage)).toBe("none");
  const log = await takeLog(page);
  expect(log.length).toBeGreaterThan(0);
  for (const l of log) expect(l.k).not.toContain("translate");

  await page.getByRole("link", { name: /Back to the subject/ }).click();
  await page.waitForURL(/\/subjects\/[^/]+$/);
  await expect(move(page)).toHaveAttribute("data-route-move", "study-out");
  await expect(move(page)).not.toHaveAttribute("data-study", "");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("every route change is instant", async ({ page }) => {
    await seed(page, true);
    await page.goto("/subjects");
    await page.locator("ul li a").first().click();
    await page.waitForURL(/\/subjects\/[^/]+$/);
    await page.getByRole("link", { name: "← Subjects" }).click();
    await page.waitForURL(/\/subjects$/);
    await expect(move(page)).toHaveAttribute("data-route-move", "back");
    expect(await takeLog(page)).toEqual([]);
  });
});

// stage 12 (PLAN_V2_MOTION §7): Cadence's own Reduce motion setting, with the OS asking for full motion
test("the in-app Reduce motion setting alone makes every route change instant, Study and tabs included", async ({ page }) => {
  await seed(page, true);
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(false);
  await page.goto("/subjects");
  await page.locator("ul li a").first().click();
  await page.waitForURL(/\/subjects\/[^/]+$/);
  await page.getByRole("link", { name: /^Open / }).first().click();
  await page.waitForURL(/\/study\//);
  await expect(move(page)).toHaveAttribute("data-study", "");
  await page.getByRole("link", { name: /Back to the subject/ }).click();
  await page.waitForURL(/\/subjects\/[^/]+$/);
  await page.getByRole("link", { name: "← Subjects" }).click();
  await page.waitForURL(/\/subjects$/);
  await page.getByRole("link", { name: "Schedule" }).first().click();
  await page.waitForURL(/\/schedule$/);
  await page.getByRole("link", { name: "Today" }).first().click();
  await page.waitForURL(/\/today$/);
  expect(await takeLog(page)).toEqual([]);
});

test("a phone has no dial behind its Now strip, so no rings and no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page);
  await page.goto("/today");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-now-strip]")).toBeVisible();
  await expect(page.locator("[data-dial-rings]")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("the rings sit behind Today's dial, above the dotted desk, and add no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1112 });
  await seed(page);
  await page.goto("/today");
  await page.keyboard.press("Escape"); // an exam-morning interrupt may be up
  const rings = page.locator("[data-dial-rings]");
  await expect(rings).toBeVisible();
  // z -10 inside an isolated Today root: above the body's dotted background, under the cards.
  // (Without the isolation, the body's own background would paint over it.)
  const layered = await rings.evaluate((e) => {
    let n = e.parentElement;
    while (n && n !== document.body && getComputedStyle(n).isolation !== "isolate") n = n.parentElement;
    return { z: getComputedStyle(e).zIndex, isolated: !!n && n !== document.body };
  });
  expect(layered).toEqual({ z: "-10", isolated: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("menus grow from their trigger and shrink away; dialogs scale in", async ({ page }) => {
  await seed(page);
  await page.goto("/today");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Quick add" }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  expect(await menu.evaluate((e) => getComputedStyle(e).animationName)).toBe("pop-in");
  // it grows from the trigger's side (Radix's popper hands over the origin)
  expect(await menu.evaluate((e) => getComputedStyle(e).getPropertyValue("--radix-popper-transform-origin").trim())).not.toBe("");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  await page.keyboard.press("?");
  const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
});
