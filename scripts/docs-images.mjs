import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { playground } from "../examples/playground/server.js";

const local = (path) => fileURLToPath(new URL(path, import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ||= local("../.cache/ms-playwright");
const { chromium } = await import("@playwright/test");
const browser = await chromium.launch();
const server = playground().listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
const asset = (name) => local("../docs/assets/" + name + ".png");
const page = await browser.newPage({ viewport: { width: 1440, height: 450 }, reducedMotion: "reduce" });
page.setDefaultTimeout(10000);
const temp = await mkdtemp(join(tmpdir(), "sc-images-"));
async function capture(selector, path, margin = 18) {
  const element = page.locator(selector);
  await element.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  const { x, y, width, height } = await element.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return { x: rect.left + scrollX, y: rect.top + scrollY, width: rect.width, height: rect.height };
  });
  const clip = {
    x: Math.floor(x) - margin,
    y: Math.floor(y) - margin,
    width: Math.ceil(width) + 2 * margin,
    height: Math.ceil(height) + 2 * margin,
  };
  await page.screenshot({ path, clip, fullPage: true });
}
const ready = () => page.evaluate(() => document.fonts.ready);
try {
  await page.goto(new URL("docs-cover.html", import.meta.url).href);
  await ready();
  await page.screenshot({ path: asset("cover") });
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [name, path, selector] of [
    ["playground", "/", "#records"],
    ["canvas", "/canvas", ".card"],
  ]) {
    await page.goto(base + path);
    await page.waitForSelector(selector);
    await ready();
    if (name === "playground") await capture("#views", asset(name), 28);
    else await page.screenshot({ path: asset(name) });
  }
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.goto(base + "/store#today");
  await page.waitForSelector(".sales-curve");
  await ready();
  await capture("#today-content", asset("today"));
  // Reserve the tallest role panel so the surrounding page stays still between frames.
  await page.locator("#today-content").evaluate((el) => (el.style.minHeight = "916px"));
  const roles = ["owner", "buyer", "finance", "growth", "owner"];
  for (const [i, role] of roles.entries()) {
    await page.click('[data-persona="' + role + '"]');
    await page.mouse.move(0, 0);
    const y = await page
      .locator("#today-content")
      .evaluate((el) => Math.floor(el.getBoundingClientRect().top + scrollY));
    const height = await page.locator("#today-content").evaluate((el) => el.offsetHeight);
    if (height !== 916) throw Error("Recheck framing for " + role);
    await page.screenshot({
      path: join(temp, i + ".png"),
      fullPage: true,
      clip: { x: 72, y: y - 17, width: 1136, height: height + 34 },
    });
  }
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    "-framerate",
    "1/3",
    "-i",
    join(temp, "%d.png"),
    "-filter_complex",
    "split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
    "-loop",
    "-1",
    local("../docs/assets/roles.gif"),
  ]);
  const frames = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "stream=nb_frames", "-of", "csv=p=0", local("../docs/assets/roles.gif")],
    { encoding: "utf8" },
  );
  if (Number(frames) !== roles.length) throw Error("Incomplete role walkthrough");
  await page.click('[data-example="0"]');
  await page.mouse.move(0, 0);
  await capture("#studio", asset("workflow"));
  await page.click("[data-route=start]");
  await page.click('[data-lens="finance"]');
  await page.mouse.move(0, 0);
  await capture("#decision-panel", asset("forecast"), 0);
} finally {
  server.close();
  await browser.close();
  await rm(temp, { recursive: true, force: true });
}
