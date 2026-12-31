import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, documentFor } from "../../../examples/playground/canvas/model.js";
import {
  encodeWorkspace,
  decodeWorkspace,
  localWorkspace,
} from "../../../examples/playground/canvas/project.js";

const page = documentFor(catalog);
test("workspace preserves editable records independently from source and rejects invalid files", () => {
  const next = { ...page, rows: [{ ...page.rows[0], name: "New <name>" }] };
  const copy = decodeWorkspace(encodeWorkspace([page, next], 1, 2));
  assert.deepEqual(copy, { pages: [page, next], active: 1, selected: 2 });
  for (const broken of [
    { ...next, rows: [...next.rows, ...next.rows] },
    { ...next, source: "" },
    { ...next, rows: [{ ...next.rows[0], amount: "x" }] },
  ]) {
    assert.throws(() => decodeWorkspace(encodeWorkspace([page, broken], 0, 1)));
  }
  assert.throws(() => decodeWorkspace(encodeWorkspace([page], -1, 0)));
  assert.throws(() => decodeWorkspace('{"schema":"future"}'));
});
test("local save is explicit, rejects stale changes and can be removed", () => {
  const map = new Map();
  const storage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
  const first = localWorkspace(storage),
    other = localWorkspace(storage);
  assert.equal(first.enabled, false);
  first.write(encodeWorkspace([page], 0, 1));
  assert.throws(() => other.write(encodeWorkspace([page], 0, 2)), /Another tab/);
  assert.deepEqual(localWorkspace(storage).read().pages, [page]);
  first.write(null);
  assert.equal(map.size, 0);
});
