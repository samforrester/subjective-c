import assert from "node:assert/strict";
export async function testToday(browser) {
  const p = await browser.newPage({ offline: true });
  p.setDefaultTimeout(4000);
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  await p.goto(new URL("../dist/canvas/Today.html", import.meta.url).href);
  const click = (s) => p.click(s);
  const route = (key) => click("[data-route=" + key + "]");
  for (const [role, label] of Object.entries({
    buyer: "At risk",
    finance: "Buying plan",
    growth: "Shelf candidates",
    owner: "Units sold",
  })) {
    await click("[data-persona=" + role + "]");
    assert.ok((await p.innerText(".brief-grid > :first-child")).includes(label));
    await click("[data-suggestion]");
    assert.ok(await p.isVisible("[data-route=start]"), await p.innerText("#draft"));
  }
  await p.fill("#route-text", "check stock then profit $10k");
  await click("#route-form button");
  assert.match(await p.innerText("#draft"), /Step 2/);
  assert.equal(await p.inputValue("#budget"), "2000");
  await click('[data-example="0"]');
  await route("start");
  assert.equal(await p.inputValue("#budget"), "1500");
  assert.equal(await p.inputValue("#objective"), "profit");
  await route("next");
  await p.fill("#budget", "850");
  await route("back");
  assert.equal(await p.inputValue("#budget"), "1500");
  await route("next");
  await route("next");
  await click('[data-add="0"]');
  assert.ok(await p.isVisible("[data-minus]"));
  await route("undo");
  assert.equal(await p.inputValue("#budget"), "2000");
  assert.equal(await p.locator("[data-minus]").count(), 0);
  await p.setViewportSize({ width: 375, height: 812 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const upload = (id, contents) =>
    p.setInputFiles(id, { name: "store.csv", mimeType: "text/csv", buffer: Buffer.from(contents) });
  await upload(
    "#upload",
    "Handle,Title,Variant SKU,Variant Price,Cost per item,Variant Inventory Qty\ncoat,Coat,RED,100,20,2",
  );
  await p.waitForSelector("#source:text('No sales history')");
  await p.locator("[data-history]").first().click();
  const daily = (sku) => upload("#daily-file", "Date,SKU,Units\n2025-04-10," + sku + ",14");
  await daily("BAD");
  await p.waitForSelector("#daily-summary:text('unknown')");
  assert.ok(await p.isDisabled("[data-daily=apply]"));
  await daily("RED");
  await p.waitForSelector("#daily-summary:text('2025-04-10')");
  await click("[data-daily=apply]");
  assert.match(await p.getAttribute(".sales-curve svg", "aria-label"), /, 14$/);
  await click('[data-example="0"]');
  await route("start");
  assert.match(await p.innerText("#forecast-note"), /2025-04-10/);
  assert.match(await p.innerText("#items"), /Coat/);
  await p.keyboard.press("Control+k");
  assert.ok(await p.isVisible("#itinerary"));
  await route("undo");
  assert.deepEqual(errors, []);
  await p.close();
  console.log("✓ Offline Today perspectives, workflow undo and daily sales forecast");
}
