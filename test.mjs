import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const p = await browser.newPage();
p.setDefaultTimeout(3500);
const url = "http://localhost:3000";
for (const width of [320, 390, 768, 1024, 1152, 1280, 1440, 1920]) {
  await p.setViewportSize({ width, height: 900 });
  for (let path of ["/", "/map"]) {
    await p.goto(url + path);
    await p.waitForSelector(".pin");
    await p.evaluate(() => document.fonts.ready);
    const blocked = await p.evaluate(() =>
      Array.from(document.querySelectorAll(".pin,.actions>*"))
        .filter((b) => {
          const r = b.getBoundingClientRect();
          return !b.contains(
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
          );
        })
        .map((b) => b.ariaLabel || b.innerText),
    );
    if (blocked.length) console.log(width, path, blocked);
  }
}
await p.goto(url);
await p.locator(".how").hover();
await p.locator(".how").focus();
await p.keyboard.press("Enter");
await p.waitForSelector("dialog[open]");
await p.keyboard.press("Escape");
await p.locator(".pin").nth(2).click();
await p.locator(".zoom button").first().click();
await p.locator("aside .primary").click();
await p.getByText("Применить проект").click();
await p.goto(url + "/dashboard");
await p.getByText("Сегодня ·").waitFor();
assert.match(await p.locator(".chart p").innerText(), /93%/);
await p.locator("input").press("ArrowLeft");
assert.match(await p.locator(".chart p").innerText(), /Вчера/);
await p.locator(".primary").click();
await p.getByRole("button", { name: "Отменить проект" }).click();
await p.getByText("Применить проект").waitFor();
await p.route("**/city.webp", (r) => r.abort());
await p.goto(url + "/map");
await p.locator(".retry").waitFor();
await p.unroute("**/city.webp");
await p.locator(".retry").click();
await p.waitForFunction(
  () => document.querySelector(".city img")?.naturalWidth > 0,
);
console.log("Passed");
await browser.close();
