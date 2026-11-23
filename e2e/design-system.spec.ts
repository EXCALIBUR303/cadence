import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/** T1 (V3): the design system showcase on /dev/tokens: depth, hover, press, loading, progress, axe in both themes. */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

async function open(page: Page, theme: "light" | "dark", reduced = false) {
  await page.addInitScript(([t, r]) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: r, accent: "iris" })), [theme, reduced] as const);
  await page.goto("/dev/tokens");
  await expect(page.getByTestId("ds-showcase")).toBeVisible();
}

for (const theme of ["light", "dark"] as const) {
  test(`axe: no WCAG A/AA violations on the design-system showcase (${theme})`, async ({ page }) => {
    await open(page, theme, true);
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      // @ts-expect-error injected above
      const r = await window.axe.run(document.querySelector('[data-testid="ds-showcase"]'), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return r.violations.map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes[0]?.html.slice(0, 160)}`);
    });
    expect(violations).toEqual([]);
  });
}

test("the five levels get a different surface and shadow", async ({ page }) => {
  await open(page, "light");
  const read = (level: number) =>
    page.locator(`[data-surface="${level}"]`).first().evaluate((el) => {
      const s = getComputedStyle(el);
      return { bg: s.backgroundColor, shadow: s.boxShadow };
    });
  const [l0, l2, l3, l4] = await Promise.all([read(0), read(2), read(3), read(4)]);
  expect(l0.shadow).toContain("inset");
  expect(new Set([l0.bg, l2.bg, l4.bg]).size).toBe(3);
  expect(l2.shadow).not.toBe(l3.shadow);
  expect(l3.shadow).not.toBe(l4.shadow);
});

test("an interactive card rises 2 px on hover; a static one stays", async ({ page }) => {
  await open(page, "light");
  const stat = page.getByText("Level 2. Does nothing on hover.").locator("xpath=ancestor::*[@data-surface][1]");
  const live = page.getByText("Rises 2 px and casts level 3 on hover").locator("xpath=ancestor::*[@data-surface][1]");
  await live.scrollIntoViewIfNeeded();
  await live.hover();
  await expect.poll(() => live.evaluate((el) => getComputedStyle(el).transform)).toBe("matrix(1, 0, 0, 1, 0, -2)");
  expect(await live.evaluate((el) => getComputedStyle(el, "::after").opacity)).toBe("1");
  await stat.hover();
  await expect.poll(() => stat.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
});

test("with reduced motion a hovered card does not move", async ({ page }) => {
  await open(page, "light", true);
  const live = page.getByText("Rises 2 px and casts level 3 on hover").locator("xpath=ancestor::*[@data-surface][1]");
  await live.scrollIntoViewIfNeeded();
  await live.hover();
  await page.waitForTimeout(300);
  expect(await live.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
});

test("context actions appear on hover and on keyboard focus", async ({ page }) => {
  await open(page, "light");
  const card = page.getByText("The control appears on hover or focus").locator("xpath=ancestor::*[@data-surface][1]");
  const actions = card.locator(".card-actions");
  await card.scrollIntoViewIfNeeded();
  await page.mouse.move(5, 5);
  await expect.poll(() => actions.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  await card.hover();
  await expect.poll(() => actions.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await page.mouse.move(5, 5);
  await card.getByRole("button", { name: "Add a deadline" }).focus();
  await expect.poll(() => actions.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
});

test("a loading button is disabled and busy, then comes back", async ({ page }) => {
  await open(page, "light");
  const btn = page.getByRole("button", { name: "Save (loads)" }).first();
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  const busy = page.getByRole("button", { name: "Saving" }).first();
  await expect(busy).toBeDisabled();
  await expect(busy).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("button", { name: "Save (loads)" }).first()).toBeEnabled({ timeout: 5000 });
});

test("a disabled button is a colour, not a fade", async ({ page }) => {
  await open(page, "light");
  const d = page.getByRole("button", { name: "Disabled" }).first();
  await expect(d).toBeDisabled();
  expect(await d.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
});

test("progress rules report their value and draw to it", async ({ page }) => {
  await open(page, "light");
  const bar = page.getByRole("progressbar", { name: "Thermodynamics revised" });
  await expect(bar).toHaveAttribute("aria-valuenow", "67");
  await bar.scrollIntoViewIfNeeded();
  await expect.poll(() => bar.locator("span").first().evaluate((el) => getComputedStyle(el).transform)).toMatch(/matrix\(0\.67/);
  await expect(page.getByRole("progressbar", { name: "Nothing revised yet" })).toHaveAttribute("aria-valuenow", "0");
});

test("on a phone the showcase does not scroll sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "light");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
