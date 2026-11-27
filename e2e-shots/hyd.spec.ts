import { chromium, test } from "@playwright/test";
const GROUPS: string[][] = [
  ["/welcome", "/welcome/blueprint", "/welcome/desk", "/welcome/orbit", "/welcome/gate"],
  ["/today", "__DAY__", "/subjects", "/schedule", "/schedule?tab=calendar&view=month"],
  ["/schedule?tab=exams", "/progress", "/pulse", "/focus", "/dev/charts"],
];
GROUPS.forEach((routes, g) => test(`console errors, routes ${g + 1}/3 (dev build)`, async () => {
  test.setTimeout(280_000);
  const b = await chromium.launch({ channel: "chrome" });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => sessionStorage.setItem("cadence:entrance-played", "1"));
  const page = await ctx.newPage();
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  await page.clock.setFixedTime(d);
  let route = "";
  const out: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || (m.type() === "warning" && /hydrat|key|act\(/i.test(m.text()))) out.push(`[${route}] ${m.type()}: ${m.text().replace(/\s+/g, " ").slice(0, 300)}`); });
  page.on("pageerror", (e) => out.push(`[${route}] pageerror: ${e.message.slice(0, 300)}`));
  await page.goto("http://localhost:3105/dev/pulse?demo=busy&history=28&go=/today", { timeout: 90_000 });
  await page.waitForURL("**/today", { timeout: 60_000 });
  await page.waitForTimeout(1800);
  const tomorrow = new Date(d.getTime() + 86_400_000);
  const ymd = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
  for (const r0 of routes) {
    const r = r0 === "__DAY__" ? `/today?date=${ymd}` : r0;
    route = r;
    try { await page.goto(`http://localhost:3105${r}`, { timeout: 60_000 }); await page.waitForTimeout(1500); } catch (e) { out.push(`[${r}] goto failed: ${String(e).slice(0, 120)}`); }
  }
  await b.close();
  console.log(`ERRORS ${g + 1}:\n` + (out.length ? out.join("\n") : "(none)"));
}));
