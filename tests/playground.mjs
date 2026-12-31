import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { playground } from "../examples/playground/server.js";
process.env.PLAYWRIGHT_BROWSERS_PATH ||= fileURLToPath(new URL("../.cache/ms-playwright", import.meta.url));
const { chromium } = await import("@playwright/test");
const { default: AxeBuilder } = await import("@axe-core/playwright");

const server = playground({
  propose: async ({ config, request }) => {
    assert.ok(config.intents.every((i) => !JSON.stringify(i).includes("Private")));
    if (request === "reject") return { steps: ["unknown"] };
    if (request === "delay") await new Promise((resolve) => setTimeout(resolve, 300));
    return { steps: ["expert", "search"] };
  },
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const click = (selector) => page.locator(selector).click();
try {
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.waitForSelector("#expert table");
  const audit = await new AxeBuilder({ page }).analyze();
  assert.deepEqual(
    audit.violations.map((v) => [v.id, v.nodes[0].target]),
    [],
  );
  if (process.env.PLAYGROUND_SHOT)
    await page.screenshot({ path: process.env.PLAYGROUND_SHOT, fullPage: true });
  await click("#expert .use");
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  await click("#memory");
  await click("#consent");
  await click("#focus .use");
  await page.reload();
  await page.waitForSelector("#focus.active");
  await click("#memory");
  await click("#consent");
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  await click("#example");
  await click('[data-step="0"]');
  await click('[data-step="1"]');
  assert.equal(await page.locator("#focus input:focus").count(), 1);
  await click("#solo");
  assert.equal(await page.locator(".panel:visible").count(), 1);
  await page.fill("#goal", 'expert then search "brand"');
  await click("#ask .dark");
  await click('[data-step="0"]');
  await click('[data-step="1"]');
  assert.equal(await page.locator("#expert .records button").count(), 1);
  await click("#solo");
  await page.fill("#goal", 'create "New then next"');
  await click("#ask .dark");
  await click('[data-step="0"]');
  assert.equal(await page.inputValue("#add input"), "New then next");
  await click("#close");
  assert.equal(await page.locator("#focus .records button").count(), 6);
  await click("#focus [data-action=create]");
  await page.fill("#add input", "Private <tag>");
  await click("#add button");
  await page.fill("#expert input", "Private");
  await click("#expert [data-item]");
  await click("#save");
  await click("#guided [data-action=filter]");
  await page.locator("#guided .records").getByText("Private <tag>").waitFor();
  await click("#records");
  await click("#compile .primary");
  await page.locator("#expert .records").getByText("Private <tag>").waitFor();
  await click("#inspect");
  const exported = JSON.parse(await page.locator("pre").textContent());
  assert.equal(exported.panels.length, 3);
  assert.ok(!JSON.stringify(exported).includes("Private"));
  await click("#close");
  await click("#remote input");
  async function request(goal) {
    await page.fill("#goal", goal);
    await click("#ask .dark");
  }
  await request("reject");
  await page.getByText(/Could not validate/).waitFor();
  await request("remote");
  await page.waitForSelector("[data-step]");
  assert.equal(await page.locator("#guided.active").count(), 1);
  await click('[data-step="0"]');
  assert.equal(await page.locator("#expert.active").count(), 1);
  await request("delay");
  await page.getByRole("button", { name: "Recipes" }).click();
  await page.waitForTimeout(400);
  assert.equal(await page.locator("[data-step]").count(), 0);
  assert.equal(await page.locator("#expert h3").textContent(), "Recipes");
  await page.setViewportSize({ width: 375, height: 812 });
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await click("#canvas");
  await page.waitForSelector(".frame .results");
  assert.equal(await page.locator(".head h2").first().textContent(), "Mise");
  assert.equal(await page.evaluate(() => sessionStorage.getItem("subjective-c:handoff")), null);
  assert.deepEqual(errors, []);
  console.log(
    "✓ Playground consent, shared records, local and remote proposals, cancellation, mobile layout and axe",
  );
} finally {
  await browser.close();
  server.close();
}
