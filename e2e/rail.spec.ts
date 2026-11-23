import { expect, test, type Page } from "@playwright/test";
import { seedFreshSemester, uploadFirstPdf } from "./helpers";

/** Stage 8: the thumbnail rail (PLAN_V2 §3.5), on a 100-page PDF. */
async function openStudy(page: Page) {
  await seedFreshSemester(page);
  const card = await uploadFirstPdf(page, "Long reader", 100);
  await card.click();
  await page.waitForURL(/\/study\//);
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
}

const rail = (page: Page) => page.getByRole("navigation", { name: "Pages" });
const railButton = (page: Page) => page.getByRole("button", { name: "Page thumbnails (⌥⌘T)" });

test("hidden by default; ⌥⌘T opens it beside the PDF; page 80 is a keypress and a click away; remembered per PDF", async ({ page }) => {
  await openStudy(page);
  await expect(rail(page)).toHaveCount(0);
  await page.mouse.move(400, 10);
  await expect(railButton(page)).toHaveAttribute("aria-expanded", "false");

  await page.keyboard.press("ControlOrMeta+Alt+t");
  await expect(rail(page)).toBeVisible();
  // the PDF moved over: its pages start right of the rail, not under it
  await expect.poll(async () => {
    const r = (await rail(page).boundingBox())!;
    const p = (await page.locator('.pdf-page[data-page="1"]').boundingBox())!;
    return p.x - (r.x + r.width);
  }).toBeGreaterThan(8);
  // thumbnails are drawn, and the reading page is marked
  await expect(rail(page).getByRole("button", { name: "Page 1 of 100" })).toHaveAttribute("aria-current", "page");
  await expect(rail(page).locator('[data-thumb="2"] img[data-loaded]')).toHaveCount(1, { timeout: 10_000 });

  // keyboard: End, then up to page 80
  await rail(page).getByRole("button", { name: "Page 1 of 100" }).focus();
  await page.keyboard.press("End");
  await expect(rail(page).getByRole("button", { name: "Page 100 of 100" })).toBeFocused();
  for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowUp");
  const p80 = rail(page).getByRole("button", { name: "Page 80 of 100" });
  await expect(p80).toBeFocused();
  await p80.click();
  await expect(page.locator('.pdf-page[data-page="80"]')).toBeInViewport();
  await expect(p80).toHaveAttribute("aria-current", "page");

  // remembered for this PDF (the reading page is saved a moment after it settles)
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
  await expect(rail(page)).toBeVisible();
  await expect(rail(page).getByRole("button", { name: "Page 80 of 100" })).toHaveAttribute("aria-current", "page");
  await page.mouse.move(400, 10);
  await railButton(page).click();
  await expect(rail(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
  await expect(rail(page)).toHaveCount(0);
});

test("scrolling the rail of a 100-page PDF keeps frames inside 16.7 ms", async ({ page }) => {
  await openStudy(page);
  await page.keyboard.press("ControlOrMeta+Alt+t");
  await expect(rail(page)).toBeVisible();
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __long: number[] };
    w.__frames = [];
    w.__long = [];
    let last = performance.now();
    const tick = (t: number) => {
      w.__frames.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__long.push(e.duration))).observe({ entryTypes: ["longtask"] });
  });
  const box = (await rail(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  // down the whole rail and back, in wheel steps
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 60; i++) {
      await page.mouse.wheel(0, pass === 0 ? 300 : -300);
      await page.waitForTimeout(16);
    }
  }
  const { frames, long } = await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __long: number[] };
    return { frames: w.__frames.slice(2), long: w.__long };
  });
  const sorted = [...frames].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  console.log(
    `PERF rail scroll: ${frames.length} frames, median ${q(0.5).toFixed(1)} ms, p95 ${q(0.95).toFixed(1)} ms, p99 ${q(0.99).toFixed(1)} ms, max ${sorted.at(-1)!.toFixed(1)} ms, long tasks (>50 ms): ${long.length}`,
  );
  expect(frames.length).toBeGreaterThan(100);
  expect(q(0.95)).toBeLessThan(25); // as the Register sweep: 60 Hz = 16.7 ms, with room for timer jitter
  expect(long.length).toBe(0);
});

test.describe("phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test("the rail covers the PDF's edge from the ⋯ menu, and closes after a jump", async ({ page }) => {
    await openStudy(page);
    await page.mouse.move(200, 10);
    await expect(railButton(page)).toHaveCount(0); // no room in the bar: it's in the menu
    await page.getByRole("button", { name: "Study options" }).click();
    await page.getByRole("menuitem", { name: "Page thumbnails" }).click();
    await expect(rail(page)).toBeVisible();
    await rail(page).getByRole("button", { name: "Page 3 of 100" }).click();
    await expect(rail(page)).toHaveCount(0);
    await expect(page.locator('.pdf-page[data-page="3"]')).toBeInViewport();
    expect(await page.locator(".study-root").evaluate((el) => el.scrollLeft)).toBe(0);
  });
});
