// Takes the screenshots of the front page from a running application: npm run build && npm start, then node scripts/shots.mjs
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";
const base = process.env.BASE_URL ?? "http://localhost:3100", out = fileURLToPath(new URL("../public/shots/", import.meta.url));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
// One after another: 3D without a GPU takes the whole processor
for (const locale of process.argv[2]?.split(",") ?? ["en", "ru", "kk"]) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await context.addInitScript((l) => { localStorage.setItem("cm2:locale", l); localStorage.setItem("cm2:prefs", JSON.stringify({ light: "day", season: "summer", quality: "high", view: "3d", hints: false })); }, locale);
  const page = await context.newPage();
  page.setDefaultTimeout(40_000);
  const save = async (name) => { await page.waitForTimeout(2500); await sharp(await page.screenshot({ timeout: 60_000 })).webp({ quality: 82 }).toFile(`${out}${name}-${locale}.webp`); };
  await page.goto(base + "/city");
  await page.waitForSelector('[data-stage="3d"]', { timeout: 40_000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press("Escape"); // the greeting of the first visit
  const dock = page.getByRole("toolbar").getByRole("button");
  await page.locator(".district-label").nth(5).click();
  await save("districts");
  await page.keyboard.press("Escape");
  await dock.nth(1).click();
  await page.locator("[role=toolbar] button[aria-pressed]").nth(3).click();
  await save("layers");
  await page.keyboard.press("Escape");
  await dock.nth(1).click();
  await page.locator("[role=toolbar] button[aria-pressed]").first().click();
  await dock.nth(2).click();
  await page.waitForTimeout(1500);
  await dock.nth(0).click();
  await page.locator("[data-kind=park]").or(page.locator("[data-kind=clinic]")).first().click();
  for (const [x, y] of [[760, 420], [700, 470], [820, 380], [640, 520], [880, 480], [600, 430]]) { await page.mouse.click(x, y); await page.waitForTimeout(700); if (await page.locator("[data-confirm]:enabled").count()) break; }
  await save("build");
  await page.goto(base + "/kazakhstan");
  await page.waitForSelector("[data-kz-map=ready]");
  await save("map");
  await context.close();
}
await browser.close();
