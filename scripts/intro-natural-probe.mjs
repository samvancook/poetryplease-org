// Does the intro play for an ordinary signed-out visitor in a test group?
// Opens plain /m (no ?intro=) on a fresh phone/desktop with the device already in a
// test group, as a real browser would report itself (not as an automated one), and
// records whether the intro appeared and when the first Swipe card appeared.
import { chromium, devices } from "playwright-core";
const base = process.env.PP_PROBE_BASE || "https://poetryplease.org";
const browser = await chromium.launch({ channel: process.env.PP_PROBE_CHANNEL || "chrome" });
for (const [name, profile] of [["phone", devices["iPhone 13"]], ["desktop", { viewport: { width: 1280, height: 900 } }]]) {
  for (const group of ["dispenser", "claw", "dispenser", "claw"]) {
    const context = await browser.newContext(profile);
    await context.addInitScript((g) => {
      Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
      try { localStorage.setItem("pp_intro_variant", g); } catch (_) {}
    }, group);
    const page = await context.newPage();
    const t0 = Date.now();
    await page.goto(base + (name === "phone" ? "/m" : "/posts-swipe"), { waitUntil: "domcontentloaded", timeout: 60000 });
    const res = await page.evaluate(() => new Promise((resolve) => {
      const start = performance.now(); let intro = null, card = null;
      const tick = () => {
        if (intro === null && document.querySelector(".pp-intro")) intro = Math.round(performance.now());
        if (card === null && document.querySelector("#feed > *")) card = Math.round(performance.now());
        if (performance.now() - start > 8000) return resolve({ intro, card, path: location.pathname });
        setTimeout(tick, 25);
      };
      tick();
    }));
    console.log(`${name} ${group}: ${res.intro !== null ? `INTRO at ${res.intro}ms` : "no intro"}, first card at ${res.card ?? "none"}ms, on ${res.path}`);
    await context.close();
  }
}
await browser.close();
