import { chromium, test } from "@playwright/test";

/** The four gallery posters (public/dev/posters/<concept>.jpg): each concept's finished first screen, small. Not a test. */
for (const [id, url, wait] of [["gate", "/welcome/gate?gate=3d", 4500], ["orbit", "/welcome/orbit", 3500], ["blueprint", "/welcome/blueprint", 6500], ["desk", "/welcome/desk", 5500]] as const) {
  test(`poster ${id}`, async () => {
    const b = await chromium.launch({ channel: "chrome", args: ["--use-gl=angle", "--use-angle=metal", "--enable-gpu"] });
    const ctx = await b.newContext({ baseURL: "http://localhost:3101", viewport: { width: 1280, height: 800 }, deviceScaleFactor: 0.5 });
    await ctx.addInitScript(() => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "light", reducedMotion: false, accent: "iris" })));
    const p = await ctx.newPage();
    await p.goto(url);
    await p.waitForTimeout(wait);
    await p.screenshot({ path: `public/dev/posters/${id}.jpg`, type: "jpeg", quality: 72 });
    await b.close();
  });
}
