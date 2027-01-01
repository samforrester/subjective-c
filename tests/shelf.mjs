import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Liquid } from "liquidjs";

export async function testShelf(browser) {
  const source = await readFile(
    new URL("../examples/shopify/theme/sections/subjective-shelf.liquid", import.meta.url),
    "utf8",
  );
  const [body, settings] = source.split("{% schema %}");
  assert.equal(JSON.parse(settings.split("{% endschema %}")[0]).presets[0].name, "Subjective shelf");
  const engine = new Liquid();
  engine.registerFilter("money", (n) => "$" + (n / 100).toFixed(2));
  engine.registerFilter("image_url", () => "/example.jpg");
  engine.registerFilter("image_tag", () => '<img src="/example.jpg" alt=""/>');
  const products = ["Jacket", "Hat <sale>", "Socks", "Sold"].map((title, i) => ({
    title,
    id: i,
    available: i !== 3,
    type: i === 2 ? "Knit" : "Outer",
    url: "/products/" + i,
    variants: [{ price: [12000, 1500, 3000, 100][i], compare_at_price: [12000, 2500, 9000, 100][i] }],
  }));
  const cart = { item_count: 1, items: [{ product: products[0] }] };
  const section = {
    id: "first",
    settings: { limit: 12, collection: { title: "Shop", url: "/shop", products } },
  };
  let html = await engine.parseAndRender(body, { section, cart });
  const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
  page.setDefaultTimeout(4000);
  await page.route("https://theme.example/**", (route) =>
    route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.goto("https://theme.example/");
  const titles = () => page.locator("strong").allTextContents();
  await page.waitForSelector("select");
  assert.deepEqual(
    await titles(),
    products.map((p) => p.title),
  );
  await page.selectOption("select", "saving");
  assert.equal((await titles())[0], "Socks");
  await page.selectOption("select", "related");
  assert.equal((await titles())[0], "Hat <sale>");
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  await page.selectOption("select", "price");
  await page.check("input");
  await page.reload();
  await page.waitForSelector("select");
  assert.equal(await page.inputValue("select"), "price");
  assert.equal((await titles()).at(-1), "Sold");
  await page.uncheck("input");
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  await page.selectOption("select", "featured");
  assert.equal((await titles())[0], "Jacket");
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  section.settings.experiment = "saving";
  html = await engine.parseAndRender(body, { section, cart });
  await page.addInitScript(() => {
    window.measured = [];
    window.Shopify = {
      customerPrivacy: { analyticsProcessingAllowed: () => location.search === "?allow" },
      analytics: { publish: (name, data) => window.measured.push([name, data]) },
    };
    document.addEventListener("click", (e) => e.preventDefault());
  });
  await page.reload();
  await page.waitForSelector("select");
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  await page.goto("https://theme.example/?allow");
  await page.waitForSelector("select");
  const assigned = await page.inputValue("select");
  await page.reload();
  await page.waitForSelector("select");
  assert.equal(await page.inputValue("select"), assigned);
  await page.locator("li a").first().click({ clickCount: 2 });
  assert.deepEqual(await page.evaluate(() => window.measured.map(([name, d]) => [name, d.event])), [
    ["subjective_shelf", "view"],
    ["subjective_shelf", "click"],
  ]);
  await page.close();
}
