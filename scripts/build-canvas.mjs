import { mkdir, writeFile } from "node:fs/promises";
import { canvasHTML } from "../examples/playground/canvas/bundle.js";
import { catalog, documentFor } from "../examples/playground/canvas/model.js";

const dist = new URL("../dist/canvas/", import.meta.url);
const html = await canvasHTML();
const snapshot = {
  doc: documentFor(catalog),
  selected: 1,
  view: { query: "", mode: "all", order: "original" },
  automatic: true,
  task: "browse",
};
const data = JSON.stringify(snapshot).replaceAll("<", "\\u003c");
const example = html.replace(
  '<div id="root"></div>',
  () => `<div id="root"></div><script id="snapshot" type="application/json">${data}</script>`,
);
await mkdir(dist, { recursive: true });
const store = await canvasHTML(true);
await writeFile(new URL("Store.html", dist), store);
await writeFile(
  new URL("Today.html", dist),
  store.replace("<head>", '<head><meta name="open-today" content="yes">'),
);
await writeFile(
  new URL("Forecast.html", dist),
  store.replace("<head>", '<head><meta name="open-forecast" content="yes">'),
);
await writeFile(new URL("Subjective-C.html", dist), html);
await writeFile(new URL("Adaptive-Inventory.html", dist), example);
console.log("✓ Offline editor and adaptive example written to dist/canvas/");
