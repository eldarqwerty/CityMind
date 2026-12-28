import { chromium } from "playwright-core";
import AxeBuilder from "@axe-core/playwright";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const context = await browser.newContext();
const p = await context.newPage();
p.on("pageerror", console.error);
for (let width of [1440, 390]) {
  await p.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  for (let path of ["", "dashboard", "map", "council"]) {
    await p.goto("http://localhost:3000/" + path);
    await p.waitForSelector("h1", { timeout: 5000 });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      path: "screenshots/" + (path || "landing") + "-" + width + ".png",
      fullPage: true,
    });
    console.log(
      width,
      path,
      await p.evaluate(() => document.body.scrollWidth),
      (await new AxeBuilder({ page: p }).analyze()).violations.map((v) => [
        v.id,
        v.nodes[0].target,
      ]),
    );
  }
}
await browser.close();
