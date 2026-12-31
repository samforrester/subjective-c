import { test } from "node:test";
import assert from "node:assert/strict";
import { recommendCollection } from "../src/index.js";
test("device constraints, stated tasks, volume and imagery inform presentation", () => {
  const options = { width: 1200, count: 8, images: 4 };
  const form = (patch) => recommendCollection({ ...options, ...patch }).form;
  assert.equal(form({}), "grid");
  assert.equal(form({ task: "find" }), "rows");
  assert.equal(form({ task: "compare" }), "table");
  assert.equal(form({ width: 380, task: "compare" }), "rows");
  assert.equal(form({ count: 14 }), "table");
  assert.equal(form({ current: "rows", width: 601 }), "rows");
  assert.equal(form({ current: "grid", width: 601 }), "grid");
  assert.throws(() => form({ images: 9 }));
  assert.throws(() => form({ width: NaN }));
});
