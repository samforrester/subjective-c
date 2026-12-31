import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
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
  // Explicit consent and safe, reversible round trips.
  const editor = await context.newPage();
  editor.setDefaultTimeout(5000);
  editor.on("pageerror", (error) => errors.push(error.message));
  const press = (id) =>
    editor
      .locator('[data-do="' + id + '"]:visible')
      .first()
      .click();
  await editor.goto("http://127.0.0.1:" + server.address().port + "/canvas");
  await editor.waitForSelector(".card");
  assert.equal(await editor.evaluate(() => localStorage.length), 0);
  await press("files");
  await press("close");
  await press("layout");
  await editor.click("#consent-layout");
  await press("lock:2");
  await press("layout");
  assert.match(await editor.innerText("#why"), /most frequent/);
  await editor.selectOption("#intent", "find");
  assert.doesNotMatch(await editor.innerText("#why"), /most frequent/);
  await editor.selectOption("#intent", "browse");
  await press("auto");
  await editor.waitForSelector(".present table");
  await press("layout");
  await editor.click("#consent-layout");
  await press("auto");
  await editor.waitForSelector(".present .card");
  await press("exit");
  await press("files");
  await press("consent");
  await editor.locator(".expert [data-do=new]").click();
  await editor.fill("[name=name]", "Saved locally");
  await editor.click("#edit .share");
  await editor.reload();
  await editor.locator(".expert").getByText("Saved locally").waitFor();
  await press("brief");
  await editor.fill("#compile textarea", "# Gear\nCreate, search, sort and filter products.");
  await editor.click("#compile .share");
  await editor.locator(".expert").getByText("Saved locally").waitFor();
  await press("files");
  const backup = editor.waitForEvent("download");
  await press("backup");
  const archive = join(temp, "workspace.json");
  await (await backup).saveAs(archive);
  await press("consent");
  assert.equal(await editor.evaluate(() => localStorage.length), 0);
  await editor.reload();
  await press("files");
  await editor.setInputFiles("#open", archive);
  await editor.click("#import");
  await editor.locator(".expert").getByText("Saved locally").waitFor();
  await press("layout");
  await editor.selectOption("#intent", "compare");
  await press("auto");
  await editor.waitForSelector(".present table");
  await editor.locator(".expert [data-do=new]").click();
  await editor.fill("[name=name]", "Draft across resize");
  await editor.setViewportSize({ width: 390, height: 844 });
  assert.equal(await editor.inputValue("[name=name]"), "Draft across resize");
  await editor.click("#edit .share");
  await editor.waitForSelector(".present .group");
  await editor.setViewportSize({ width: 1200, height: 800 });
  await editor.waitForSelector(".present table");
  await editor.locator(".expert").getByText("Draft across resize").waitFor();
  await press("exit");
  await press("files");
  await editor.setInputFiles("#open", {
    name: "Equipment.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('Label,Description,Total\nCamera,Photo,"$1,090.50"\nWatch,Accessories,200'),
  });
  await editor.selectOption('[data-field="amount"]', "2");
  await editor.click("#read-sheet");
  assert.equal(await editor.locator(".expert tbody tr").count(), 2);
  assert.ok((await editor.locator(".expert tbody").textContent()).includes("$1,090.5"));
  await press("files");
  const csv = editor.waitForEvent("download");
  await press("csv");
  assert.equal((await csv).suggestedFilename(), "equipment.csv");
  await editor.reload();
  await press("files");
  const full = JSON.parse(await readFile(archive, "utf8"));
  full.pages = Array(40).fill(full.pages[full.active]);
  await editor.setInputFiles("#open", {
    name: "full.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(full)),
  });
  await editor.click("#restore");
  assert.equal(await editor.locator(".page").count(), 40);
  await editor.locator(".expert").getByText("Saved locally").waitFor();
  await press("files");
  await editor.setInputFiles("#open", archive);
  await editor.getByText(/Import would exceed/).waitFor();
  assert.equal(await editor.locator("#restore").count(), 0);
  await editor.close();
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
  await action("exit");
  await page.getByRole("button", { name: "Workspace menu" }).click();
  await page.getByText("Workspace files", { exact: true }).click();
  await page.setInputFiles("#open", file);
  await page.click("#import");
  assert.equal(await page.locator(".group button").count(), 7);
  assert.deepEqual(errors, []);
  console.log(
    "✓ Canvas source dimensions, shared search and editing, undo, page switching, offline HTML, mobile and axe",
  );
} finally {
  await browser.close();
  server.close();
  await rm(temp, { recursive: true, force: true });
}
