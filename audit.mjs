import { mkdir } from "node:fs/promises";
await mkdir("screenshots", { recursive: true });
import { chromium } from "playwright-core";
import AxeBuilder from "@axe-core/playwright";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const context = await browser.newContext();
const p = await context.newPage();
p.on("pageerror", (e) => {
  console.error(e);
  process.exitCode = 1;
});
for (let width of [1440, 390]) {
  await p.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  for (let path of ["", "dashboard", "map", "council"]) {
    await p.goto("http://127.0.0.1:3100/" + path);
    await p.waitForSelector("h1", { timeout: 5000 });
    if (path === "council") await p.waitForSelector(".reports");
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      path: "screenshots/" + (path || "landing") + "-" + width + ".png",
      fullPage: true,
    });
    const actual = await p.evaluate(() => document.body.scrollWidth);
    const violations = (
      await new AxeBuilder({ page: p }).analyze()
    ).violations.map((v) => [v.id, v.nodes[0].target]);
    console.log(width, path, actual, violations);
    if (actual !== width || violations.length) process.exitCode = 1;
  }
}
await browser.close();
