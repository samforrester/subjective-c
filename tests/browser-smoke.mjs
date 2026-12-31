import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { devProject } from "subjective-c";

process.env.PLAYWRIGHT_BROWSERS_PATH ||= fileURLToPath(new URL("../.cache/ms-playwright", import.meta.url));
const { chromium } = await import("@playwright/test");
const { default: AxeBuilder } = await import("@axe-core/playwright");

const app = await devProject(new URL("../examples/orbit", import.meta.url).pathname, { port: 0 });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ reducedMotion: "reduce" });
const page = await context.newPage();

try {
  await page.goto(`${app.url}?seed=browser-smoke`);
  await page.getByRole("heading", { name: /which san francisco/i }).first().waitFor();
  const canonicalUrl = page.url();
  const snapshot = () => page.evaluate(() => ({
    variant: window.SubjectiveC.variant.id,
    visitor: window.SubjectiveC.visitorModel,
    storage: JSON.stringify(sessionStorage),
    url: location.href
  }));
  const initial = await snapshot();
  await page.getByRole("button", { name: /hike then dinner then dancing/i }).click();
  const controls = page.getByRole("region", { name: "Plan controls" });
  await controls.getByText("Preview your plan").waitFor();
  assert.deepEqual(await snapshot(), initial);
  await controls.getByRole("button", { name: "Dismiss" }).click();
  assert.deepEqual(await snapshot(), initial);
  await page.evaluate(() => window.SubjectiveC.previewJourney({ steps: ["outdoors", "north-beach", "nightlife"] }));
  await controls.getByRole("button", { name: /outside mode/i }).click();
  const outside = await snapshot();
  assert.equal(outside.visitor.intent, "outdoors");
  assert.equal(outside.url, canonicalUrl);
  await controls.getByRole("button", { name: /north beach date/i }).click();
  assert.equal((await snapshot()).visitor.intent, "north-beach");
  assert.equal(await page.locator('[aria-current="step"]:focus').count(), 1);
  const audit = await new AxeBuilder({ page }).include(".sc-journey").analyze();
  assert.deepEqual(audit.violations.map(v => v.id), []);
  await controls.getByRole("button", { name: "Undo" }).click();
  assert.deepEqual(await snapshot(), outside);
  await page.getByText("Why this view?", { exact: true }).click();
  await page.getByRole("button", { name: "Reset my view" }).click();
  assert.equal(await controls.count(), 0);

  await page.getByRole("textbox", { name: "Describe what you want" }).fill("a quiet sunset hike with ocean views");
  await page.getByRole("textbox", { name: "Describe what you want" }).press("Enter");
  await page.getByRole("heading", { name: /find the edge of the city/i }).waitFor();
  if (page.url() !== canonicalUrl) throw new Error(`Adaptive search changed the canonical URL: ${page.url()}`);
  await page.getByText("Outside mode", { exact: true }).first().waitFor();
  await page.keyboard.press("/");
  const search = page.getByRole("searchbox");
  await search.fill("no-result-by-design");
  await page.getByText(/no matching places/i).waitFor();
  await search.fill("Sotto Mare");
  await page.getByRole("button", { name: "Open Sotto Mare" }).click();
  await page.getByRole("dialog").getByText("Sotto Mare", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal((await snapshot()).visitor.intent, "outdoors");
  await search.fill("");
  await page.getByRole("button", { name: /open lands end coastal trail/i }).click();
  await page.getByRole("dialog").waitFor();
  await page.getByRole("dialog").getByLabel("Close").click();
  if (await page.getByRole("dialog").isVisible()) await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByText("Why this view?", { exact: true }).click();
  await page.getByRole("button", { name: "Reset my view" }).click();
  await page.getByRole("heading", { name: /which san francisco/i }).waitFor();
  const enforcement = await page.evaluate(async () => {
    const { mountSubjective } = await import("./_subjective/runtime/browser.js");
    const host = document.createElement("div");
    document.body.append(host);
    const base = window.SubjectiveC;
    const primaryCapability = base.manifest.capabilities.find(({ kind }) => kind === "create")
      || base.manifest.capabilities.find(({ required }) => required)
      || base.manifest.capabilities[0];
    const actionId = primaryCapability.id;
    const securedPlan = {
      ...base.plan,
      actions: base.plan.actions.map((action) => action.id === actionId ? {
        ...action,
        permission: "places:use",
        destructive: true,
        confirmation: { title: "Confirm create", description: "Test confirmation", confirmLabel: "Create" }
      } : action)
    };
    let executed = 0;
    let denied = 0;
    const wait = () => new Promise((resolve) => setTimeout(resolve, 0));
    mountSubjective(host, {
      ...base,
      plan: securedPlan,
      devtools: false,
      callbacks: { onAction: () => executed++, onActionDenied: () => denied++ }
    });
    host.querySelector(`[data-sc-action="${actionId}"]`).click();
    await wait();
    const deniedWithoutHost = { executed, denied };

    mountSubjective(host, {
      ...base,
      plan: securedPlan,
      devtools: false,
      callbacks: {
        authorizeAction: () => true,
        confirmAction: () => true,
        onAction: () => executed++,
        onActionDenied: () => denied++
      }
    });
    host.querySelector(`[data-sc-action="${actionId}"]`).click();
    await wait();
    const authorized = { executed, denied };
    host.remove();
    return { deniedWithoutHost, authorized };
  });
  if (enforcement.deniedWithoutHost.executed !== 0 || enforcement.deniedWithoutHost.denied !== 1 || enforcement.authorized.executed !== 1) {
    throw new Error(`Action enforcement failed: ${JSON.stringify(enforcement)}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(app.url + "?seed=demo&interpretation=dream-fold");
  await page.getByRole("button", { name: /hike then dinner then dancing/i }).click();
  await controls.getByText("Preview your plan").waitFor();
  await page.getByText("Why this view?", { exact: true }).click();
  await page.getByRole("button", { name: "Reset my view" }).click();
  assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true);
  await page.setViewportSize({ width: 1280, height: 720 });
  const interpretations = ["muni-control", "sutro-fog", "sfo-departures", "ferry-tide", "mission-neon", "golden-gate", "exploratorium-lab", "ship-command", "bart-platform", "gravity-well", "dream-fold"];
  for (const interpretation of interpretations) {
    await page.goto(`${app.url}?seed=audit&interpretation=${interpretation}`);
    const results = await new AxeBuilder({ page }).exclude(".sc-inspector").analyze();
    if (results.violations.length) {
      const details = results.violations.flatMap(({ id, nodes }) => nodes.map(({ target }) => `${id}: ${target.join(" ")}`));
      throw new Error(`Accessibility violations for ${interpretation}: ${details.join(", ")}`);
    }
  }
  console.log("✓ adaptive search, canonical URL stability, reset transparency, permission enforcement, confirmation, keyboard search, dialogs, and eleven-lens axe checks passed");
} finally {
  await context.close();
  await browser.close();
  app.close();
}
