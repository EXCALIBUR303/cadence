import { expect, test } from "@playwright/test";

/**
 * V3 task 15: no React hydration errors on the landing pages in the production build (#418, #423,
 * #425: a text or structure mismatch). Honest limit: React checks *attributes* (styles) only in
 * development, and that is where the V2 sample-week section's mismatch lived (Motion writes the
 * server's transform with 4 decimals and the client's with full precision). That one was found and
 * verified in the dev build (a console sweep of 15 routes, clean now); this spec guards the rest.
 */
for (const path of ["/welcome", "/welcome/v2", "/welcome/blueprint", "/welcome/desk", "/welcome/orbit", "/welcome/gate", "/welcome/desk-gate"]) {
  test(`${path} hydrates without a mismatch`, async ({ page }) => {
    const bad: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" && /#418|#423|#425|hydrat/i.test(m.text())) bad.push(m.text().slice(0, 200));
    });
    page.on("pageerror", (e) => {
      if (/#418|#423|#425|hydrat/i.test(e.message)) bad.push(e.message.slice(0, 200));
    });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await page.waitForTimeout(2500); // past hydration and the intro's first moves
    expect(bad).toEqual([]);
  });
}
