import { chromium, test } from "@playwright/test";

/** Task 12 pictures: the inbox popover and /pulse, with a due deadline on the busy demo at 12:00. */
const BASE = process.env.BASE_URL ?? "http://localhost:3102";
const SIZE = { desktop: { width: 1440, height: 900, scale: 1 }, tablet: { width: 834, height: 1112, scale: 1 }, phone: { width: 390, height: 844, scale: 2 } } as const;

test("task 12 shots", async () => {
  test.setTimeout(200_000);
  const b = await chromium.launch({ channel: "chrome" });
  for (const [device, theme] of [["desktop", "light"], ["desktop", "dark"], ["tablet", "light"], ["phone", "light"], ["phone", "dark"]] as const) {
    const { width, height, scale } = SIZE[device];
    const phone = device === "phone";
    const ctx = await b.newContext({ baseURL: BASE, viewport: { width, height }, deviceScaleFactor: scale, isMobile: phone, hasTouch: phone || device === "tablet" });
    await ctx.addInitScript((t) => {
      if (!localStorage.getItem("cadence:prefs")) localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: false, accent: "iris" }));
      sessionStorage.setItem("cadence:entrance-played", "1");
    }, theme);
    const page = await ctx.newPage();
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    await page.clock.setFixedTime(d);
    await page.goto("/dev/pulse");
    await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
    await page.getByText("Seeded: 8 subjects · 3 exams").waitFor();
    await page.locator("section", { hasText: "Add a deadline due in" }).getByRole("button", { name: "100 min" }).click();
    await page.getByText("Deadline in 100 min").waitFor();
    await page.goto("/pulse");
    await page.locator("[data-inbox='page']").waitFor();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `docs/v3/shots-t12-pulse-${device}-${theme}.png` });
    if (device !== "tablet") {
      await page.goto("/today");
      await page.getByRole("button", { name: /^Inbox/ }).waitFor();
      await page.waitForTimeout(800);
      await page.getByRole("button", { name: /^Inbox/ }).click();
      await page.getByLabel("Pulse inbox").waitFor();
      await page.waitForTimeout(700);
      await page.screenshot({ path: `docs/v3/shots-t12-bell-${device}-${theme}.png` });
    }
    await ctx.close();
  }
  await b.close();
});
