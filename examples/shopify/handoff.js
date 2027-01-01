import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { compileStoreRoute } from "../playground/store/workflow.js";

// Pin the interpretation as well as the text: a changed parser must not silently
// reinterpret an already selected workflow when the operator restarts.
function describe(shop, brief) {
  const steps = compileStoreRoute(brief, true).map(({ id, patch }) => ({ id, patch }));
  const content = JSON.stringify({ shop, brief, steps }, null, 2);
  const id = createHash("sha256").update(content).digest("hex");
  return { id, content, steps };
}
export async function stageToday(root, shop, brief) {
  const { id, content, steps } = describe(shop, brief);
  const dir = join(root, "today");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, id + ".json");
  try {
    await writeFile(path, content, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code !== "EEXIST" || (await readFile(path, "utf8")) !== content) throw error;
  }
  return { id, steps };
}
export async function readToday(root, shop, id) {
  if (!/^[a-f0-9]{64}$/.test(id)) throw Error("Use --today=<workflow ID> from the playground terminal.");
  const input = await readFile(join(root, "today", id + ".json"), "utf8");
  const { brief } = JSON.parse(input);
  const expected = describe(shop, brief);
  if (expected.id !== id || expected.content !== input)
    throw Error("Today workflow changed or belongs to a different shop. Stage it again.");
  return brief;
}
