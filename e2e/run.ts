/**
 * Browser checks of a finished build: npm run build && npm run e2e
 * Starts its own server with a temporary database. Groups run in parallel: pages, city, mayor, council, scene, classic.
 * npm run e2e -- city scene     runs only the named groups
 * E2E_URL=https://… npm run e2e  checks a published site. It creates a few guest cities there.
 * E2E_SHARE holds the share token of a protected Vercel preview
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { chromium, type Browser, type BrowserContextOptions, type Page } from "playwright-core";

const PORT = Number(process.env.E2E_PORT ?? 3217), REMOTE = process.env.E2E_URL?.replace(/\/$/, ""), url = REMOTE ?? `http://localhost:${PORT}`, dir = mkdtempSync(join(tmpdir(), "citymind-e2e-"));
const SHOTS = "screenshots";
const problems: string[] = [], done: string[] = [], measured: Record<string, unknown> = {};
const ok = (text: string) => { done.push(text); console.log("  ok  " + text); };

/** A page whose errors fail the run. Without WebGL the application uses its 2D map, which is also what we test here. */
async function open(browser: Browser, path: string, o: BrowserContextOptions & { webgl?: boolean; storage?: Record<string, string>; name: string }) {
  const { webgl = false, storage = {}, name, ...context } = o;
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...context });
  await c.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, storage);
  if (!webgl) await c.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) { return type.startsWith("webgl") ? null : (get as (...a: unknown[]) => unknown).call(this, type, ...rest); } as typeof get; });
  const page = await c.newPage();
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/webgl|ERR_INTERNET_DISCONNECTED/i.test(m.text()) && !m.location().url.includes("vercel.live")) problems.push(`${name}: console ${m.text().slice(0, 200)}`); });
  if (process.env.E2E_SHARE) await c.request.get(`${url}/?_vercel_share=${process.env.E2E_SHARE}`);
  await page.goto(url + path);
  return page;
}

async function axe(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  for (const v of violations) problems.push(`${name}: axe ${v.id} ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}
const PAGES: [string, string][] = [["/", "[data-landing] h1"], ["/city", "[role=toolbar]"], ["/council", "[data-graph]"], ["/scenarios", "[data-lab=ready]"], ["/mayors", "[data-board=ready]"], ["/kazakhstan", "[data-kz-map]"], ["/methodology", "[data-experiment]"], ["/classic", "h1"]];
async function pages(browser: Browser) {
  const queue = [390, 768, 1440, 1920].flatMap((width) => PAGES.map(([path, ready]) => ({ width, path, ready })));
  await Promise.all([0, 1].map(async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const { width, path, ready } = job, name = `${path} at ${width}`;
      const page = await open(browser, path, { viewport: { width, height: width < 500 ? 844 : 900 }, reducedMotion: "reduce", name });
      await page.waitForSelector(ready);
      await page.waitForTimeout(300);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (wide > 0) problems.push(`${name}: wider than the screen by ${wide}px`);
      await axe(page, name);
      await page.context().close();
    }
  }));
  // Clicks reach the links although the front page lets the pointer through to the city
  const front = await open(browser, "/", { name: "header" });
  await front.waitForSelector("[data-landing] h1");
  await front.getByRole("banner").getByRole("link", { name: "Methodology" }).click();
  await front.waitForURL("**/methodology");
  await front.context().close();
  ok("the links of the front page header answer clicks");
  ok(`${PAGES.length * 4} combinations of page and width: no overflow, axe`);
}
/** A new city asks how to play. */
const freePlay = (page: Page) => page.locator("[data-start]").getByRole("button", { name: /^Free play/ }).click();

async function city(browser: Browser) {
  const page = await open(browser, "/city", { name: "city" });
  await page.waitForSelector("[data-stage='2d']");
  await freePlay(page);
  const businesses = Number(await page.locator("[data-businesses]").getAttribute("data-businesses"));
  if (businesses < 8) problems.push(`only ${businesses} businesses on the map`);
  const month = () => page.locator("time").first().innerText();
  const jump = async (label: string) => { await page.getByRole("button", { name: "Move forward" }).click(); await page.getByRole("button", { name: label, exact: true }).click(); };
  const cash = () => page.getByRole("group", { name: "Key figures" }).or(page.locator("header [role=group]").first()).first().innerText();
  const running = page.locator("[data-section=construction] li button").first();
  await page.getByRole("button", { name: "Construction", exact: true }).click();
  const before = await cash();
  await page.locator("[data-section=construction]").getByRole("button", { name: /^Clinic/ }).click();
  await page.getByRole("button", { name: "Suggest sites" }).click();
  await page.locator("[data-inspector] li button").first().click();
  await page.locator("[data-confirm]:enabled").click();
  await page.keyboard.press("Escape");
  assert.notEqual(await cash(), before);
  ok("a clinic is placed on a suggested site and paid from the budget");
  assert.match(await running.innerText(), /Clinic/);
  await running.click();
  await page.locator("[data-inspector] h2", { hasText: "Clinic" }).waitFor();
  await jump("1 year");
  assert.equal(await month(), "Jan 2028");
  await page.getByRole("button", { name: /^Upgrade to level 2/ }).click();
  await page.locator("[data-inspector]").getByText("Being upgraded").first().waitFor();
  await jump("1 year");
  await page.locator("[data-inspector]").getByText(/level 2/i).first().waitFor();
  await axe(page, "city with open panels");
  ok("time advances, the clinic is finished and upgraded");
  await page.getByText("saved on the server").or(page.locator("[aria-label*='saved on the server']")).or(page.locator("[title*='saved on the server']")).first().waitFor({ state: "attached" });
  await page.reload();
  await page.waitForSelector("[role=toolbar]");
  assert.equal(await month(), "Jan 2029");
  ok("the city is the same after a reload");
  // Without the cookie the server knows nothing about this player and offers a new city
  await page.waitForTimeout(1500); await page.context().clearCookies({ name: "cm_sid" });
  const kept = await month();
  await page.reload(); await page.waitForSelector("[role=toolbar]"); await page.waitForTimeout(1500);
  assert.equal(await month(), kept);
  await page.reload(); await page.waitForSelector("[role=toolbar]"); await page.waitForTimeout(800);
  assert.equal(await month(), kept);
  ok("the browser gives the city back to a server that has lost it");
  const save = await page.evaluate(async () => (await (await fetch("/api/v2/city")).json()) as object);
  assert.ok(JSON.stringify(save).includes('"level":2'));
  // A second building is ordered and demolished again
  await page.getByRole("button", { name: "Construction", exact: true }).click();
  await page.locator("[data-section=construction]").getByRole("button", { name: /^Park/ }).click();
  await page.getByRole("button", { name: "Suggest sites" }).click();
  await page.locator("[data-inspector] li button").first().click();
  await page.locator("[data-confirm]:enabled").click();
  await page.keyboard.press("Escape");
  await running.filter({ hasText: "Park" }).click();
  await page.locator("[data-inspector]").getByRole("button", { name: "Demolish" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Demolish" }).click();
  await page.locator("[data-inspector]").waitFor({ state: "detached" });
  assert.equal(await page.locator("[data-section=construction] li button", { hasText: "mo. left" }).count(), 0);
  ok("a building is demolished after a confirmation");
  // Without a connection the city goes on and is sent later
  await page.context().setOffline(true);
  await jump("1 month");
  assert.equal(await month(), "Feb 2029");
  await page.locator("[aria-label*='server is unavailable'],[title*='server is unavailable']").first().waitFor({ state: "attached" });
  await page.context().setOffline(false);
  await jump("1 month");
  await page.locator("[aria-label*='saved on the server'],[title*='saved on the server']").first().waitFor({ state: "attached", timeout: 20_000 });
  ok("a lost connection does not stop the city and the changes are sent later");
  // Interface languages
  for (const [locale, word] of [["ru", "Строить"], ["kk", "Салу"]]) { await page.evaluate((l) => localStorage.setItem("cm2:locale", l), locale); await page.reload(); await page.getByRole("toolbar").getByRole("button").first().waitFor(); assert.equal(await page.evaluate(() => document.documentElement.lang), locale); assert.match(await page.getByRole("toolbar").innerText(), new RegExp(word)); }
  ok("Russian and Kazakh interface");
  await page.context().close();
}

async function mayor(browser: Browser) {
  const page = await open(browser, "/city", { name: "mayor" });
  await page.locator("[data-start]").getByRole("button", { name: /^Become mayor/ }).click();
  for (const name of [/^Reduce unemployment/, /^Clean the air/, /^Open six small businesses/]) await page.locator("dialog [data-pledges]").getByRole("button", { name }).click();
  await axe(page, "promises");
  await page.locator("dialog [data-office]").click();
  await page.locator("[data-poll]").waitFor();
  ok("a new city offers a term, three promises start it");
  await page.locator("[data-requests]").getByRole("button", { name: "Show a site" }).first().click();
  await page.locator("[data-confirm]:enabled").click();
  await page.keyboard.press("Escape");
  await page.locator("[data-requests]").getByText(/Under construction/).waitFor();
  await page.getByRole("button", { name: "Construction", exact: true }).click();
  await page.locator("[data-section=construction]").getByRole("button", { name: /^Shops/ }).click();
  await page.getByRole("button", { name: "Suggest sites" }).click();
  await page.locator("[data-inspector] li button").first().click();
  await page.locator("[data-confirm]:enabled").click();
  await page.keyboard.press("Escape");
  ok("a request of residents and a shop are built on suggested sites");
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await page.locator("[data-advice] [data-weak]").first().locator("ul button").first().waitFor();
  await page.waitForTimeout(400);
  await axe(page, "advice");
  ok("the city shows what is weak and what helps");
  await page.getByRole("button", { name: "Move forward" }).click();
  await page.getByRole("button", { name: "5 years", exact: true }).click();
  const result = page.locator("[data-election]");
  await result.waitFor();
  assert.equal(await page.locator("time").first().innerText(), "Jan 2031");
  await page.waitForTimeout(400);
  await axe(page, "election");
  await page.screenshot({ path: SHOTS + "/election.png" });
  ok("the clock stops at the election");
  // The table takes a name only
  const forged = await page.context().request.post(url + "/api/v2/board", { headers: { "X-CityMind": "1" }, data: { name: "Browser check", score: 99999 } });
  assert.equal(forged.status(), 400);
  await result.locator("[data-publish] input").fill("Browser check");
  await result.locator("[data-publish] button").click();
  await result.getByText(/^Place \d+/).waitFor();
  await result.locator("[data-share]").click();
  await page.waitForFunction(() => document.querySelector<HTMLInputElement>("[data-link]")?.value);
  const link = await page.locator("[data-link]").inputValue();
  await page.goto(url + "/mayors");
  await page.locator("[data-mine]", { hasText: "Browser check" }).waitFor();
  await axe(page, "table of mayors");
  ok("the server confirms the result by playing the term again");
  const guest = await open(browser, new URL(link).pathname, { name: "guest", viewport: { width: 390, height: 844 } });
  await guest.locator("[data-visit]").waitFor();
  assert.match(await guest.locator("[data-visit] header").innerText(), /Jan 2031/);
  assert.equal(await guest.getByRole("button", { name: "Build", exact: true }).count(), 0);
  await guest.waitForTimeout(400);
  await axe(guest, "shared city");
  await guest.getByRole("link", { name: "Play" }).click();
  await guest.locator("[data-start]").waitFor();
  assert.equal(await guest.locator("time").first().innerText(), "Jan 2027");
  await guest.context().close();
  ok("the link shows the city to another visitor, who keeps an own one");
  await page.getByRole("button", { name: "Remove my result" }).click();
  await page.locator("[data-mine]").waitFor({ state: "detached" });
  await page.goto(url + "/city");
  await result.getByRole("button", { name: "Continue without elections" }).click();
  await page.getByRole("button", { name: "Move forward" }).click();
  await page.getByRole("button", { name: "1 month", exact: true }).click();
  assert.equal(await page.locator("time").first().innerText(), "Feb 2031");
  ok("the result can be removed and the city goes on without elections");
  await page.context().close();
}

async function council(browser: Browser) {
  for (const path of ["/council", "/mayors"]) {
    const context = await browser.newContext(), first = await context.newPage(), given: Promise<string | null>[] = [];
    if (process.env.E2E_SHARE) await context.request.get(`${url}/?_vercel_share=${process.env.E2E_SHARE}`);
    first.on("response", (r) => { if (r.url().includes("/api/v2/")) given.push(r.headerValue("set-cookie")); });
    const list = first.waitForResponse((r) => r.url().endsWith("/api/v2" + (path === "/council" ? path : "/board"))), own = first.waitForResponse((r) => r.url().endsWith("/api/v2/city"));
    await Promise.all([first.goto(url + path), list, own]);
    const sessions = (await Promise.all(given)).filter((v) => v?.includes("cm_sid")).length;
    assert.equal(sessions, 1, `${path} gives a new visitor ${sessions} sessions`);
    await context.close();
  }
  ok("a new visitor gets one session on every page");
  const page = await open(browser, "/council", { name: "council" });
  await page.getByRole("textbox").first().fill("I have $50 million. How can I reduce unemployment without increasing air pollution?");
  await page.getByRole("button", { name: "Send" }).click();
  await page.locator("[data-decision]").first().waitFor({ timeout: 40_000 });
  for (const node of ["economy", "finance", "environment", "infrastructure", "social", "critic"]) assert.match((await page.locator(`[data-node=${node}]`).getAttribute("data-status")) ?? "", /completed|conflict/);
  assert.equal(await page.locator("[data-node=apply]").getAttribute("data-status"), "idle");
  const version = () => page.evaluate(async () => { const r = await (await fetch("/api/v2/city")).json(); return JSON.stringify(r).match(/"version":(\d+)/)?.[1]; });
  const before = await version();
  await axe(page, "council with a report");
  ok("five advisors and the reviewer answer, the plan waits for a decision");
  await page.getByRole("button", { name: /^Approve for/ }).first().click();
  await page.locator("[data-outcome=approved]").first().waitFor();
  assert.notEqual(await version(), before);
  ok("the plan changes the city only after approval");
  await page.goto(url + "/scenarios");
  await page.waitForSelector("[data-lab=ready]");
  assert.ok((await page.locator("[data-ranking] li").count()) >= 5);
  await page.getByRole("button", { name: "20 y" }).click();
  await page.waitForSelector("[data-lab=ready][data-months='240']");
  ok("the lab compares five futures over twenty years");
  await page.goto(url + "/kazakhstan");
  await page.getByRole("button", { name: "Import data" }).click();
  await page.locator("input[type=file]").setInputFiles({ name: "test.csv", mimeType: "text/csv", buffer: Buffer.from("date,indicator,value,unit\n" + [10, 12, 13, 15, 16, 17].map((v, i) => `${2015 + i},test,${v},units`).join("\n")) });
  await page.getByRole("button", { name: "Add to the city" }).click();
  await page.locator("dialog [role=alert]").waitFor();
  const fields = page.locator("dialog input:not([type=file]), dialog textarea");
  for (const [i, v] of ["Test", "Fixture", "", "2015-2020", "City", "units", "2021", "Test only", "Not real"].entries()) await fields.nth(i).fill(v);
  await page.getByRole("button", { name: "Add to the city" }).click();
  await page.locator("[data-dataset]").waitFor();
  await page.goto(url + "/methodology");
  await page.locator("[data-backtest] select option").nth(1).waitFor({ state: "attached" });
  await page.locator("[data-backtest] select").selectOption({ index: 1 });
  assert.equal(await page.locator("[data-backtest] tbody tr").count(), 3);
  ok("data need a source, stay in the browser and can be used for a forecast check");
  await page.context().close();
}

interface Stats { frameMs: number; calls: number; triangles: number; geometries: number; textures: number; tier: string; dpr: number }
async function scene(browser: Browser) {
  const page = await open(browser, "/", { webgl: true, name: "scene", viewport: { width: 1280, height: 800 }, storage: { "cm2:prefs": '{"light":"day","quality":"medium","view":"3d"}' } });
  await page.waitForSelector("[data-stage='3d']", { timeout: 40_000 });
  await page.evaluate(() => { document.querySelector("canvas")!.dataset.first = "1"; });
  await page.getByRole("button", { name: "Launch Simulation" }).first().click();
  await page.waitForURL("**/city");
  await page.waitForSelector("main:not([data-entering]) [role=toolbar]");
  await freePlay(page);
  assert.equal(await page.locator("canvas[data-first]").count(), 1);
  ok("the front page and the city share one WebGL scene");
  const stats = async () => { await page.evaluate(() => { delete (window as { __citymind?: unknown }).__citymind; }); await page.waitForFunction(() => "__citymind" in window, undefined, { timeout: 30_000 }); return page.evaluate(() => (window as unknown as { __citymind: Stats }).__citymind); };
  const heap = async () => { const s = await page.context().newCDPSession(page); await s.send("HeapProfiler.collectGarbage"); const r = await s.send("Runtime.getHeapUsage"); await s.detach(); return Math.round(r.usedSize / 1e5) / 10; };
  await page.waitForTimeout(2500);
  // Points around the centre until a building answers
  let hit = false;
  for (const [x, y] of [[640, 400], [560, 430], [720, 440], [500, 380], [800, 360]]) { await page.mouse.click(x, y); await page.waitForTimeout(500); if (await page.locator("[data-inspector]").count()) { hit = true; break; } }
  assert.ok(hit, "a click selects a building");
  await page.keyboard.press("Escape");
  ok("a click in the 3D scene opens the card of an object");
  const first = await stats(), heapFirst = await heap();
  const rounds = async () => { for (let i = 0; i < 3; i++) { await page.goBack(); await page.waitForSelector("[data-landing]"); await page.goForward(); await page.waitForSelector("[role=toolbar]"); } };
  await rounds();
  const middle = await stats();
  await rounds();
  const last = await stats(), heapLast = await heap();
  measured.scene = { note: "software rendering without a GPU, frame time does not describe a real device", first, last, heapMB: [heapFirst, heapLast] };
  // Things that come into view for the first time add a few objects once, a leak adds them in every round
  const grows = (a: typeof first, b: typeof first) => b.geometries > a.geometries + 6 || b.textures > a.textures + 2;
  assert.ok(!(grows(first, middle) && grows(middle, last)), `GPU objects grow: ${JSON.stringify([first, middle, last])}`);
  assert.ok(heapLast < heapFirst + 25, `memory grows: ${heapFirst} to ${heapLast} MB`);
  assert.ok(first.calls < 400 && first.triangles < 1_500_000);
  ok(`GPU objects and memory stay stable after navigation (${heapFirst} to ${heapLast} MB)`);
  await page.screenshot({ path: SHOTS + "/scene.png", timeout: 30_000 });
  // Last, because a turned camera brings other objects into view and that would disturb the count above
  const view = () => page.locator(".district-label").evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(); return [e.textContent, r.x, r.y] as const; }));
  assert.equal(await page.locator("[data-pad]").count(), 0);
  await page.evaluate(async () => { for (let i = 0; i < 4; i++) { document.querySelector("canvas")!.dispatchEvent(new WheelEvent("wheel", { deltaX: 6, deltaY: 4, clientX: 640, clientY: 400, bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 30)); } });
  await page.locator("[data-pad] button").click();
  assert.equal(await page.locator("[data-pad]").count(), 0);
  const before = await view();
  await page.mouse.move(640, 330); await page.mouse.down(); await page.mouse.move(800, 330, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(1500);
  const after = await view(), moves = before.flatMap(([name, x]) => { const same = after.find((a) => a[0] === name); return same ? [same[1] - x] : []; });
  // Turning moves the near side one way and the far side the other way
  assert.ok(Math.min(...moves) < -5 && Math.max(...moves) > 5, "one finger turns the camera: " + moves.map(Math.round));
  ok("two fingers tell a touchpad, then one pressed finger turns the camera");
  await page.context().close();
}

async function classic(browser: Browser) {
  const page = await open(browser, "/classic/map", { name: "classic", storage: { "cm:v1": "[2,3]" } });
  await page.waitForSelector(".pin");
  await page.goto(url + "/classic/council");
  await page.getByText("Активных проектов — 2").waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("cm:migrated")), "1");
  await page.getByRole("button", { name: "Отменить проект" }).click();
  await page.getByText("Активных проектов — 1").waitFor();
  await page.reload();
  await page.getByText("Активных проектов — 1").waitFor();
  await page.goto(url + "/classic/dashboard");
  await page.getByText("+7 дней").click();
  await page.getByText("День 7 ·").waitFor();
  ok("the classic version imports old projects and keeps its own city");
  await page.goto(url + "/dashboard");
  await page.waitForURL("**/city");
  ok("old addresses lead to the new screens");
  await page.context().close();
}

/** Land outside is bought, a mine is built on it and earns money after a year. */
async function land(browser: Browser) {
  const page = await open(browser, "/city", { name: "land" });
  await freePlay(page);
  assert.equal(await page.locator("[data-plot]").count(), 10);
  await page.getByRole("button", { name: "Construction", exact: true }).click();
  await page.locator("[data-section=construction]").getByRole("button", { name: /^Mine/ }).click();
  await page.locator("[data-needs-land] button").first().click();
  await axe(page, "plot for sale");
  await page.locator("[data-buy]").click();
  await page.locator("[data-extract]:enabled").click();
  await page.locator("[data-confirm]:enabled").click();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("[data-owned=true]").count(), 1);
  ok("a plot with ore is bought and a mine is started on it");
  await page.getByRole("button", { name: "Move forward" }).click();
  await page.getByRole("button", { name: "1 year", exact: true }).click();
  await page.getByRole("button", { name: "Move forward" }).click();
  await page.getByRole("button", { name: "1 month", exact: true }).click();
  await page.getByRole("button", { name: "Economy", exact: true }).click();
  await page.getByRole("row", { name: /^Sale of raw materials/ }).waitFor();
  await page.locator("[aria-label*='saved on the server'],[title*='saved on the server']").first().waitFor({ state: "attached" });
  // The server has checked the same steps
  const saved = await page.evaluate(async () => (await (await fetch("/api/v2/city")).json()) as { state: { land: number[]; placed: { kind: string }[] } });
  assert.equal(saved.state.land.length, 1);
  assert.deepEqual(saved.state.placed.map((p) => p.kind), ["road", "mine"]);
  // A click on the map opens another plot, a key does the same
  await page.locator("[data-plot][data-owned=false] rect").first().focus();
  await page.keyboard.press("Enter");
  await page.locator("[data-inspector] [data-buy]").waitFor();
  ok("the mine sells ore, the save has the land, a plot opens from the keyboard");
  await page.context().close();
}
const GROUPS = { pages, city, mayor, land, council, scene, classic };
async function main() {
  const names = process.argv.slice(2).filter((x): x is keyof typeof GROUPS => x in GROUPS), chosen = names.length ? names : (Object.keys(GROUPS) as (keyof typeof GROUPS)[]);
  mkdirSync(SHOTS, { recursive: true });
  const server = REMOTE ? null : spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env: { ...process.env, CITYMIND_DB: join(dir, "test.db"), OPENAI_API_KEY: "" }, stdio: "ignore" });
  const proxy = REMOTE && process.env.HTTPS_PROXY;
  const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"], ...(proxy ? { proxy: { server: proxy } } : {}), executablePath: process.env.CHROMIUM_PATH ?? "/opt/pw-browsers/chromium", args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const started = Date.now();
  try {
    for (let i = 0; !REMOTE && i < 60; i++) { if (await fetch(url + "/api/health").then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 250)); }
    const run = (g: keyof typeof GROUPS) => GROUPS[g](browser).catch((e: Error) => { problems.push(`${g}: ${e.message.split("\n").slice(0, 4).join(" ")}`); });
    // 3D without a GPU takes the whole processor, so this group runs after the others
    await Promise.all(chosen.filter((g) => g !== "scene").map(run));
    if (chosen.includes("scene")) await run("scene");
  } finally { await browser.close(); server?.kill(); rmSync(dir, { recursive: true, force: true }); }
  writeFileSync(SHOTS + "/e2e.json", JSON.stringify({ done, problems, measured }, null, 2));
  for (const p of problems) console.log("  FAIL " + p);
  console.log(`${done.length} checks passed, ${problems.length} problems, ${Math.round((Date.now() - started) / 1000)} s`);
  if (Object.keys(measured).length) console.log(JSON.stringify(measured));
  process.exitCode = problems.length ? 1 : 0;
}
void main();
