// Pass Apple's disclosure-indicator-in-list@2x.png as an argument. No network needed.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { canvasHTML } from "../examples/playground/canvas/bundle.js";
process.env.PLAYWRIGHT_BROWSERS_PATH ||= fileURLToPath(new URL("../.cache/ms-playwright", import.meta.url));
const { chromium } = await import("@playwright/test");
if (!process.argv[2]) throw new Error("Pass the 704 × 432 Apple disclosure indicator PNG.");
const reference = await readFile(process.argv[2]);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 352, height: 216 }, deviceScaleFactor: 2 });
  await page.setContent(await canvasHTML());
  await page.evaluate(() => {
    const group = document.querySelector(".group").cloneNode(true);
    while (group.children.length > 3) group.lastChild.remove();
    for (const row of group.children) {
      row.children[0].textContent = "Title";
      row.children[1].textContent = "Detail";
    }
    // Isolate the list on the same padded and rounded artboard as the HIG illustration.
    document.body.innerHTML =
      '<div class="sc-system rows" style="padding:30px;height:216px;border-radius:32px"></div>';
    document.querySelector(".rows").append(group);
  });
  const generated = await page.screenshot({ omitBackground: true, path: process.argv[3] });
  const images = [reference, generated].map((buf) => "data:image/png;base64," + buf.toString("base64"));
  const result = await page.evaluate(async (imgs) => {
    const pixels = await Promise.all(
      imgs.map(async (url) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        if (img.width !== 704 || img.height !== 432) throw new Error("Expected a 704 × 432 fixture.");
        const canvas = document.createElement("canvas");
        canvas.width = 704;
        canvas.height = 432;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, 704, 432).data;
      }),
    );
    let same = 0;
    for (let i = 0; i < pixels[0].length; i += 4)
      if (pixels[0].subarray(i, i + 4).every((value, j) => value === pixels[1][i + j])) same++;
    return { same, total: 704 * 432, different: 704 * 432 - same };
  }, images);
  console.log("Grouped-list fixture only, including background. Exact RGBA comparison", result);
} finally {
  await browser.close();
}
