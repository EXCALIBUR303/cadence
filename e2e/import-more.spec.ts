import { expect, test, type Page } from "@playwright/test";
import { samplePdf, seedFreshSemester } from "./helpers";

/** Import from laptop, the edges: Cancel writes nothing; Quick add picks any subject; Back keeps choices. */
const dialog = (page: Page) => page.getByTestId("import-dialog");

test("Cancel after reading files writes nothing", async ({ page }) => {
  await seedFreshSemester(page);
  await page.goto("/subjects");
  await page.locator('main a[href^="/subjects/"]').first().click();
  await page.waitForURL(/\/subjects\/[^/]+$/);
  await page.getByRole("button", { name: "Import into a unit…" }).click();
  await dialog(page).locator('input[type="file"]').setInputFiles([samplePdf("Never saved", 3)]);
  await expect(dialog(page).locator('[data-testid="staged-file"][data-status="ready"]')).toHaveCount(1, { timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText("Add your lecture PDFs, then group them into units.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Never saved" })).toHaveCount(0);
});

test("from Quick add: pick another subject, Back keeps the files, import goes to that subject", async ({ page }) => {
  await seedFreshSemester(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Quick add" }).click();
  await page.getByRole("menuitem", { name: "Import PDFs" }).click();
  await dialog(page).locator('input[type="file"]').setInputFiles([samplePdf("Sets and relations", 5)]);
  await expect(dialog(page).locator('[data-testid="staged-file"][data-status="ready"]')).toHaveCount(1, { timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Next" }).click();

  const subjectSelect = dialog(page).getByLabel("Subject");
  const second = (await subjectSelect.locator("option").nth(1).innerText()).trim();
  await subjectSelect.selectOption({ label: second });
  await dialog(page).getByRole("button", { name: "Back" }).click();
  await expect(dialog(page).getByTestId("staged-file")).toHaveText(/Sets and relations\.pdf/);
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await expect(subjectSelect.locator("option:checked")).toHaveText(second);
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await dialog(page).getByRole("button", { name: "Import 1 PDF" }).click();
  await expect(dialog(page).getByRole("status")).toHaveText(`1 PDF added to ${second} · Unsorted.`, { timeout: 20_000 });

  await dialog(page).getByRole("button", { name: "Open subject" }).click();
  await expect(page.locator("main h1").first()).toContainText(second);
  await expect(page.getByRole("link", { name: "Open Sets and relations" })).toBeVisible();
});
