import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";

const here = fileURLToPath(new URL("./", import.meta.url));
export async function canvasHTML(store = false) {
  const { outputFiles } = await build({
    absWorkingDir: here,
    entryPoints: [store ? "../store/store.js" : "workspace.js"],
    bundle: true,
    write: false,
    target: "es2022",
    outdir: "out",
    minify: true,
    legalComments: "inline",
    loader: { ".jpg": "dataurl", ".woff2": "dataurl" },
  });
  const output = (ext) => outputFiles.find((file) => file.path.endsWith(ext)).text;
  const licenses = await Promise.all(
    [
      "../../../LICENSE",
      "./photos/README.md",
      "../../../node_modules/papaparse/LICENSE",
      "../../../node_modules/dompurify/LICENSE",
      "../../../packages/runtime/src/systems/vendor/vercel/LICENSE",
      "../../../packages/runtime/src/systems/vendor/sds/LICENSE",
      "../../../node_modules/geist/LICENSE.txt",
      "../../../node_modules/@fontsource-variable/inter/LICENSE",
      "../../../node_modules/lucide/LICENSE",
    ].map((path) => readFile(new URL(path, import.meta.url), "utf8")),
  );
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Subjective C · ${store ? "Store" : "Canvas"}</title><style>${output(".css")}</style></head><body><div id="root"></div><script id="licenses" type="text/plain">${licenses.join("\n")}</script><script id="bundle">${output(".js")}</script></body></html>`;
}
