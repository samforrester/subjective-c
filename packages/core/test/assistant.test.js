import test from "node:test";
import assert from "node:assert/strict";
import { createAssistantCatalog, createViewMemory } from "../src/index.js";

test("memory requires consent, ranks recent votes, survives reload and forgets", () => {
  const data = new Map();
  const store = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
  const load = () => createViewMemory(store, "app", ["grid", "rows"]);
  const memory = load();
  memory.choose("grid");
  assert.equal(data.size, 0);
  data.set("app", "invalid");
  assert.equal(memory.snapshot().enabled, false);
  memory.enable();
  assert.throws(() => memory.choose("arbitrary text"));
  for (let i = 0; i < 12; i++) memory.choose("grid");
  for (let i = 0; i < 5; i++) memory.choose("rows");
  assert.deepEqual(load().snapshot(), { enabled: true, counts: { grid: 5, rows: 5 }, preferred: "rows" });
  memory.forget();
  assert.equal(data.size, 0);
});

test("assistant sees only shared, unrestricted actions for the same product", () => {
  const actions = [
    { id: "search" },
    { id: "edit", permission: "write" },
    { id: "delete", destructive: true },
    { id: "sort" },
  ];
  const plan = { manifestHash: "demo", actions, reachableCapabilities: actions.map((a) => a.id) };
  const other = { ...plan, reachableCapabilities: ["search", "edit", "delete"] };
  assert.deepEqual(
    createAssistantCatalog([plan, other], [], actions).intents.map((a) => a.id),
    ["search"],
  );
  assert.throws(() => createAssistantCatalog([plan, { ...other, manifestHash: "other" }], [], actions));
});
