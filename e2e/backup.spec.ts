import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedFreshSemester, uploadFirstPdf } from "./helpers";

test("export a backup, lose the data, and restore it", async ({ page }) => {
  await seedFreshSemester(page);
  await uploadFirstPdf(page, "Keep me safe", 12);

  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).fill("backup");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Back up & storage" });
  await expect(dialog).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Download backup" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^cadence-backup-\d{4}-\d{2}-\d{2}\.zip$/);
  const path = await download.path();
  expect(readFileSync(path).subarray(0, 2).toString()).toBe("PK"); // a real zip
  await expect(dialog.getByText(/Last backup: today/)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  // a bad file is explained and changes nothing
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).fill("backup");
  await page.keyboard.press("Enter");
  await dialog.getByLabel("Choose a backup file").setInputFiles({ name: "x.zip", mimeType: "application/zip", buffer: Buffer.from("not a zip") });
  await expect(dialog.getByRole("alert")).toContainText("readable");

  // wipe, then restore the real one
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.goto("/dev/pulse");
  const wipe = page.getByRole("button", { name: "Hold to wipe all data" });
  await wipe.focus();
  await page.keyboard.down(" "); // a hold, not a click: the wipe asks for it
  await page.waitForTimeout(1300);
  await page.keyboard.up(" ");
  await expect(page.getByText("Wiped", { exact: true })).toBeVisible(); // the wipe is async: wait for it
  await page.goto("/subjects");
  await expect(page.locator('main a[href^="/subjects/"]')).toHaveCount(0); // nothing left

  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).fill("backup");
  await page.keyboard.press("Enter");
  await dialog.getByLabel("Choose a backup file").setInputFiles(path);
  await expect(dialog.getByRole("group", { name: "Restore preview" })).toContainText("1 PDF");

  const hold = dialog.getByRole("button", { name: /Hold to replace everything/ });
  await expect(hold).toBeInViewport(); // the dialog scrolls the preview into view for you
  await hold.hover(); // waits for the smooth scroll to settle, then points at the button
  await page.mouse.down();
  await page.waitForURL("**/today", { timeout: 15_000 });
  await page.mouse.up();

  await page.goto("/subjects");
  await page.locator('main a[href^="/subjects/"]').first().click();
  await expect(page.getByRole("link", { name: "Open Keep me safe" })).toBeVisible();
});
