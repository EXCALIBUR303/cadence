import { expect, test, type Page } from "@playwright/test";
import { seedFreshSemester } from "./helpers";

/**
 * Stage 9: four-corner alignment of the timetable photo (PLAN_V2 §3.6). A generated "photo"
 * (a grid drawn on a canvas) is added in Trace mode; dragging one corner must carry the photo's
 * own corner with it, to within 2 px.
 */
async function photoPng(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 420;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = "#222";
    for (let x = 0; x <= 600; x += 100) g.strokeRect(x, 0, 0.5, 420);
    for (let y = 0; y <= 420; y += 60) g.strokeRect(0, y, 600, 0.5);
    return c.toDataURL("image/png");
  });
  return Buffer.from(dataUrl.split(",")[1], "base64");
}

/** Where the photo's corner `i` (0 TL, 1 TR, 2 BR, 3 BL) is drawn on screen, read from its matrix3d. */
async function photoCorner(page: Page, i: number) {
  return page.evaluate((i) => {
    const img = document.querySelector<HTMLImageElement>("[data-trace-layer] img")!;
    const host = img.parentElement!.getBoundingClientRect();
    const m = new DOMMatrix(getComputedStyle(img).transform);
    const w = img.offsetWidth;
    const h = img.offsetHeight;
    const [x, y] = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ][i];
    const p = m.transformPoint(new DOMPoint(x, y));
    return { x: host.left + p.x / p.w, y: host.top + p.y / p.w };
  }, i);
}

async function openWithPhoto(page: Page) {
  await seedFreshSemester(page);
  await page.goto("/schedule");
  await expect(page.getByRole("heading", { name: "Schedule" })).toBeVisible();
  await page.getByLabel("Choose a timetable photo").setInputFiles({ name: "timetable.png", mimeType: "image/png", buffer: await photoPng(page) });
  // a new photo opens straight into aligning
  await expect(page.getByRole("button", { name: "Done aligning" })).toBeVisible();
  await expect(page.locator("[data-corner]")).toHaveCount(4);
}

test("dragging one corner carries the photo's corner with it, to within 2 px, and is remembered", async ({ page }) => {
  await openWithPhoto(page);
  const handle = page.locator('[data-corner="1"]'); // top-right
  await expect(handle).toBeVisible();
  await page.waitForTimeout(400); // the handles pop out of the centre first
  const box = (await handle.boundingBox())!;
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const before = await photoCorner(page, 1);
  expect(Math.hypot(before.x - start.x, before.y - start.y)).toBeLessThan(2);

  // drag it in and down, off any grid intersection, holding Alt so it lands exactly where dropped
  const to = { x: start.x - 37, y: start.y + 23 };
  await page.keyboard.down("Alt");
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up("Alt");

  await expect.poll(async () => {
    const c = await photoCorner(page, 1);
    return Math.hypot(c.x - to.x, c.y - to.y);
  }).toBeLessThan(2);
  // the other corners stayed put: the photo now has a slanted top edge (a real perspective map)
  const tl = await photoCorner(page, 0);
  const tr = await photoCorner(page, 1);
  expect(Math.abs(tr.y - tl.y)).toBeGreaterThan(15);

  // remembered after a reload, at the same place on the grid (the grid itself may sit higher on
  // the page once aligning is over: its help text is shorter)
  const layer = page.locator("[data-trace-layer]");
  const host = (await layer.boundingBox())!;
  const onGrid = { x: to.x - host.x, y: to.y - host.y };
  await page.reload();
  await expect(page.locator("[data-trace-layer] img")).toBeVisible();
  await expect.poll(async () => {
    const c = await photoCorner(page, 1);
    const h = (await layer.boundingBox())!;
    return Math.hypot(c.x - h.x - onGrid.x, c.y - h.y - onGrid.y);
  }).toBeLessThan(2);
});

test("a corner dropped near a grid intersection snaps onto it", async ({ page }) => {
  await openWithPhoto(page);
  await page.waitForTimeout(400);
  const cols = page.locator('[data-day="2"]'); // Tuesday: its top-left is an intersection
  const col = (await cols.boundingBox())!;
  const handle = page.locator('[data-corner="0"]');
  const box = (await handle.boundingBox())!;
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const target = { x: col.x, y: col.y + 56 }; // Tuesday 09:00
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(target.x + 7, target.y - 6, { steps: 8 }); // 9 px off: inside the 12 px pull
  await page.mouse.up();
  await expect.poll(async () => {
    const c = await photoCorner(page, 0);
    return Math.hypot(c.x - target.x, c.y - target.y);
  }).toBeLessThan(2);
});

test("a photo saved before four-corner alignment (a box) loads as a rectangle", async ({ page }) => {
  await openWithPhoto(page);
  // replace the saved transform with the old format, then reload
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("cadence:trace:"))!;
    localStorage.setItem(key, JSON.stringify({ x: 0.1, y: 0.05, w: 0.6, h: 0.4, opacity: 0.5 }));
  });
  await page.reload();
  await expect(page.locator("[data-trace-layer] img")).toBeVisible();
  const host = (await page.locator("[data-trace-layer]").boundingBox())!;
  const W = host.width;
  const want = [
    { x: 0.1, y: 0.05 },
    { x: 0.7, y: 0.05 },
    { x: 0.7, y: 0.45 },
    { x: 0.1, y: 0.45 },
  ];
  for (let i = 0; i < 4; i++) {
    const c = await photoCorner(page, i);
    expect(Math.abs(c.x - (host.x + want[i].x * W))).toBeLessThan(1.5);
    expect(Math.abs(c.y - (host.y + want[i].y * W))).toBeLessThan(1.5);
  }
});
