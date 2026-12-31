import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { playground } from "../examples/playground/server.js";
process.env.PLAYWRIGHT_BROWSERS_PATH ||= fileURLToPath(new URL("../.cache/ms-playwright", import.meta.url));
const { chromium } = await import("@playwright/test");
const { default: AxeBuilder } = await import("@axe-core/playwright");
const server = playground().listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch();
const temp = await mkdtemp(join(tmpdir(), "canvas-"));
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(5000);
  const click = (sel) => page.locator(sel).click();
  const action = (id) => click('[data-do="' + id + '"]:visible');
  await page.goto("http://127.0.0.1:" + server.address().port + "/canvas");
  await page.waitForSelector(".card");
  await page.evaluate(() => document.fonts.ready);
  if (process.env.CANVAS_SHOT) await page.screenshot({ path: process.env.CANVAS_SHOT });
  assert.equal(await page.locator(".frame").count(), 3);
  const stats = await page.evaluate(() => {
    const width = (s) => document.querySelector(s).offsetWidth;
    const style = (s) => getComputedStyle(document.querySelector(s));
    return [
      width(".focus"),
      width(".group"),
      document.querySelector(".group button").offsetHeight,
      style(".group").borderRadius,
      style(".card").borderRadius,
      style(".text-body-strong").fontSize,
      style(".expert th").fontFamily,
      style(".expert table").borderRadius,
    ];
  });
  assert.deepEqual(stats, [352, 292, 52, "28px", "8px", "16px", "Geist, sans-serif", "12px"]);
  const audit = await new AxeBuilder({ page }).analyze();
  assert.deepEqual(
    audit.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
    [],
  );
  await page.fill(".focus input", "camera");
  for (const s of [".group button", ".card", "tbody tr"]) assert.equal(await page.locator(s).count(), 2);
  await page.fill(".focus input", "");
  await click(".expert [data-do=new]");
  const name = "Study </script><b>42</b>";
  await page.fill("[name=name]", name);
  await page.fill("[name=amount]", "17.5");
  await click("#edit .share");
  assert.equal(await page.locator(".frame .results").getByText(name, { exact: true }).count(), 3);
  await action("undo");
  assert.equal(await page.locator(".group button").count(), 6);
  await action("redo");
  await action("add-page");
  await page.fill("textarea", "# Private notes\nCreate and search tasks.\n## Records\n- Design review");
  await click("#compile .share");
  assert.equal(await page.locator(".group button").count(), 1);
  await action("template:1");
  await action("template:4");
  assert.equal(await page.locator(".group button").first().textContent(), "Design review");
  await action("template:0");
  assert.equal(await page.locator(".group button").count(), 7);
  await click(".layer[data-do='select:0']");
  await click(".dock [data-do=solo]");
  assert.equal(await page.locator(".frame").count(), 1);
  const download = page.waitForEvent("download");
  await click(".right .share");
  const file = join(temp, "test.html");
  await (await download).saveAs(file);
  await context.setOffline(true);
  await page.goto(pathToFileURL(file).href);
  await page.waitForSelector(".present .focus");
  assert.equal(await page.locator(".group button").count(), 7);
  await page.locator(".group button").first().click();
  assert.equal(await page.inputValue("[name=name]"), name);
  await action("close");
  await action("cycle");
  assert.equal(await page.locator(".card").count(), 7);
  assert.ok(
    await page.evaluate(() =>
      Array.from(document.images).every((img) => img.complete && img.naturalWidth > 0),
    ),
  );
  await page.setViewportSize({ width: 375, height: 812 });
  await action("cycle");
  assert.ok(
    await page.evaluate(
      () =>
        document.body.scrollWidth <= innerWidth &&
        document.querySelector(".results").scrollWidth <= document.querySelector(".results").clientWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "✓ Canvas source dimensions, shared search and editing, undo, page switching, offline HTML, mobile and axe",
  );
} finally {
  await browser.close();
  server.close();
  await rm(temp, { recursive: true, force: true });
}
