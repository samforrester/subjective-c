import { testToday } from "./today.mjs";
import { testShelf } from "./shelf.mjs";
import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { playground } from "../examples/playground/server.js";
import { catalog, plan, allocate, prices } from "../examples/playground/store/catalog.js";

const text =
  'Handle,Title,Variant SKU,Option1 Value,Variant Price,Cost per item,Variant Inventory Qty,Image Src\r\ncoat,"Coat, wool",C1,Red,100,60,1,\r\ncoat,,C2,Blue,200,70,8,\r\ncoat,,,,,,,photo\r\nshirt,Shirt,S1,,10,,0,';
const input = catalog(text);
assert.equal(input.rows.length, 3);
assert.equal(input.rows[1].name, "Coat, wool");
const proposed = plan(input.rows, { discount: 50, margin: 30, target: 10 });
assert.deepEqual(
  proposed.map((r) => r.next),
  [8572, 10000, 1000],
);
assert.deepEqual(
  allocate(proposed, 13000).map((r) => r.order),
  [1, 1, 0],
);
assert.equal(prices(input, proposed), text.replace(",100,", ",85.72,").replace(",200,", ",100.00,"));
assert.throws(() => catalog("Handle,Title,Variant Price\na,b,no"));
for (let budget = 0; budget < 100000; budget += 521) {
  const rows = allocate(proposed, budget);
  assert.ok(rows.reduce((v, r) => v + r.order * r.cost, 0) <= budget);
  assert.ok(rows.every((r, i) => r.order <= proposed[i].order));
}
process.env.PLAYWRIGHT_BROWSERS_PATH ||= fileURLToPath(new URL("../.cache/ms-playwright", import.meta.url));
const { chromium } = await import("@playwright/test");
import { stageToday, readToday } from "../examples/shopify/handoff.js";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const root = await mkdtemp(join(tmpdir(), "today-"));
let staged;
const server = playground({
  stage: async (brief) => (staged = await stageToday(root, "fixture.myshopify.com", brief)),
  shopify: {
    domain: "fixture.myshopify.com",
    shop: async () => ({}),
    sales: async () => new Map([["v", Array(56).fill(2)]]),
    catalog: async () => [
      {
        id: "v",
        title: "Large",
        price: "25.00",
        inventoryQuantity: 3,
        sku: "X",
        inventoryItem: { tracked: true, unitCost: { amount: "10.00", currencyCode: "USD" } },
        product: { title: "Synced jacket", status: "ACTIVE", handle: "jacket" },
      },
    ],
  },
}).listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
  const view = (m) => page.click('[data-mode="' + m + '"]');
  const download = async () => {
    const pending = page.waitForEvent("download");
    await page.click("#export");
    return readFile(await (await pending).path(), "utf8");
  };
  await page.goto("http://127.0.0.1:" + server.address().port + "/store");
  await page.waitForSelector("tbody tr");
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  await view("Forecast");
  assert.equal(await page.locator(".weekly").count(), 6);
  await page.fill("#budget", "2000");
  await page.selectOption("#objective", "profit");
  assert.match(await page.innerText("#metrics"), /Gross profit/);
  const orderPlan = await download();
  assert.match(orderPlan, /Order units,Unit cost/);
  assert.doesNotMatch(orderPlan, /NaN|undefined/);
  assert.match(orderPlan, /Studio headphones|Mirrorless camera|Running shoes/);
  await page.click('[data-lens="finance"]');
  assert.match(await page.innerText(".insight"), /25%/);
  await page.click('[data-plan="availability"]');
  assert.equal(await page.inputValue("#objective"), "availability");
  await page.click("#remember");
  await view("Storefront");
  await page.reload();
  await page.waitForSelector(".cards img");
  assert.match(await page.innerText("#memory"), /Starts in Storefront/);
  await page.click("#remember");
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  await page.check("#sales-history");
  await page.click("#sync");
  await page.getByText("Synced jacket").waitFor();
  assert.equal(await page.locator("#export").isVisible(), false);
  assert.equal(await page.locator("#set-discount").inputValue(), "0");
  await view("Forecast");
  assert.equal(await page.locator("tbody td").nth(3).innerText(), "34");
  assert.match(await download(), /Synced jacket,Large,3,31,10.00/);
  await view("Replenish");
  await page.locator("#set-target").press("End");
  assert.match(await download(), /Synced jacket/);
  await view("Today");
  await page.click('[data-example="0"]');
  await page.click("[data-route=start]");
  await page.click("[data-route=undo]");
  assert.equal(staged, undefined);
  await page.click('[data-example="0"]');
  await page.click("[data-route=start]");
  await page.click("[data-route=next]");
  await page.click("[data-route=next]");
  const result = page.waitForResponse((r) => r.url().endsWith("/api/shopify/today"));
  await page.click("[data-route=next]");
  assert.equal((await result).status(), 201);
  const brief = await readToday(root, "fixture.myshopify.com", staged.id);
  assert.match(brief, /Maximize profit with .1,500/);
  await assert.rejects(readToday(root, "another.myshopify.com", staged.id));
  assert.equal((await stageToday(root, "fixture.myshopify.com", brief)).id, staged.id);
  await page.context().setOffline(true);
  await page.goto(new URL("../dist/canvas/Store.html", import.meta.url).href);
  assert.equal(await page.locator("#sync").count(), 0);
  await page.setInputFiles("#upload", {
    name: "variants.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(text),
  });
  await page.waitForSelector("text=Loaded variants.csv.", { state: "visible" });
  const range = (id, n) =>
    page.locator("#set-" + id).evaluate((el, n) => {
      el.value = n;
      el.dispatchEvent(new Event("input"));
    }, n);
  await range("discount", 50);
  await range("margin", 30);
  assert.equal(await download(), prices(input, proposed));
  await range("target", 5);
  await page.check("#surplus");
  assert.equal(await download(), text.replace(",200,", ",100.00,"));
  await view("Replenish");
  await page.fill("#budget", "125");
  assert.match(await download(), /C1,"Coat, wool",Red,1,2,60.00/);
  await view("Storefront");
  await page.click("[data-add='1']");
  assert.match(await page.innerText("#basket"), /100.00/);
  await page.setViewportSize({ width: 375, height: 812 });
  for (const mode of ["Storefront", "Replenish", "Pricing"]) {
    await view(mode);
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), mode);
  }
  await page.goto(new URL("../dist/canvas/Forecast.html", import.meta.url).href);
  await page.waitForSelector('[data-plan="profit"][aria-pressed=true]');
  assert.equal(await page.inputValue("#budget"), "2000");
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await page.click('[data-lens="growth"]');
  await page.click("[data-focus-item]");
  assert.ok(await page.inputValue("#query"));
  await testToday(browser);
  await testShelf(browser);
  assert.deepEqual(errors, []);
  console.log("✓ Store memory, variant round trip, pricing, budget, cart and offline phone layout");
} finally {
  await browser.close();
  server.close();
  await rm(root, { recursive: true, force: true });
}
