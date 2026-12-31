import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

process.env.PLAYWRIGHT_BROWSERS_PATH ||= fileURLToPath(new URL("../.cache/ms-playwright", import.meta.url));
const { chromium } = await import("@playwright/test");
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ offline: true, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
  page.on("request", (request) => {
    if (/^https?:/.test(request.url())) errors.push(request.url().slice(0, 200));
  });
  const open = (name) => page.goto(new URL("../dist/canvas/" + name + ".html", import.meta.url).href);
  await open("Subjective-C");
  await page.waitForSelector(".card");
  await page.click("[data-do=files]:visible");
  await page.waitForSelector("#open");
  await open("Adaptive-Inventory");
  await page.waitForSelector(".present .grid img");
  await page.waitForFunction(() => Array.from(document.images).every((img) => img.naturalWidth));
  await page.click(".pbar [data-do=layout]");
  await page.selectOption("#intent", "compare");
  await page.click("[data-do=auto]");
  await page.waitForSelector("table");
  await page.setViewportSize({ width: 390, height: 812 });
  await page.waitForSelector(".group");
  assert.deepEqual(errors, []);
  console.log("✓ Both offline downloads work without network requests and adapt to task and width");
} finally {
  await browser.close();
}
