import assert from "node:assert/strict";
import test from "node:test";
import { createVisitorModel, observeVisitorSignal, normalizeAdaptationConfig } from "../src/index.js";

const config = { storage: "none", intents: [
  { id: "trail", label: "Outdoors", keywords: ["hike"] },
  { id: "club", label: "Nightlife" }
] };

test("normalization preserves memory-only consent across API calls", () => {
  assert.equal(normalizeAdaptationConfig(normalizeAdaptationConfig(config)).storage, "memory");
});

test("explanations retain catalog terms only, never the matching user token", () => {
  const next = observeVisitorSignal(createVisitorModel(config), { kind: "search", text: "hike-private" }, config);
  assert.match(next.reasons[0], /hike/);
  assert.doesNotMatch(JSON.stringify(next), /private/);
});

test("a deliberate switch wins immediately and remains reversible", () => {
  let model = createVisitorModel(config);
  for (let i = 0; i < 40; i++) model = observeVisitorSignal(model, { kind: "search", text: "hike" }, config);
  for (const intent of ["club", "trail", "club"]) {
    model = observeVisitorSignal(model, { kind: "select", intent }, config);
    assert.equal(model.intent, intent);
  }
});

test("invalid stored weights cannot poison future choices", () => {
  const model = createVisitorModel(config, { revision: "bad", scores: { trail: "Infinity", club: "x" } });
  assert.equal(model.revision, 0);
  assert.deepEqual(model.scores, { trail: 0, club: 0 });
});
