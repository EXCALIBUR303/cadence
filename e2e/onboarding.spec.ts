import { expect, test } from "@playwright/test";

test("a first-time visitor sets up Cadence and lands on a populated Today", async ({ page }) => {
  // a device with no semester lands on the landing page first; Start leads into onboarding
  await page.goto("/");
  await page.waitForURL("**/welcome");
  await page.getByRole("link", { name: "Start your semester" }).first().click();
  await page.waitForURL("**/onboarding");

  await page.getByRole("button", { name: "Begin" }).click();
  await page.getByPlaceholder("Your name").fill("Asha");
  await page.getByRole("button", { name: "Continue" }).click();

  // choosing a field moves straight on to its branches
  await page.getByRole("button", { name: /Engineering/ }).first().click();
  await expect(page.getByRole("heading", { name: /Which branch of Engineering/ })).toBeVisible();
  await page.getByRole("button", { name: "Keep it broad" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByRole("button", { name: "Continue" }).click(); // year/semester as offered
  await page.getByRole("button", { name: "Continue" }).click(); // seeded subjects as offered

  await page.getByRole("radio", { name: /Later/ }).click();
  await page.getByRole("button", { name: "Finish setup" }).click();

  await page.waitForURL("**/today", { timeout: 20_000 });
  await expect(page.getByText("Asha").first()).toBeVisible();

  // the shell is revealed and the data is really stored: it survives a reload
  await expect(page.getByRole("link", { name: "Subjects" }).first()).toBeVisible();
  await page.reload();
  await page.waitForURL("**/today");
  await expect(page.getByText("Asha").first()).toBeVisible();
  await page.getByRole("link", { name: "Subjects" }).first().click();
  await expect(page.locator('main a[href^="/subjects/"]').first()).toBeVisible();
});

test("a returning visitor skips onboarding", async ({ page }) => {
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "Fresh (as after onboarding)" }).click();
  await expect(page.getByText("Seeded: Fresh")).toBeVisible();
  await page.goto("/");
  await page.waitForURL("**/today");
});
