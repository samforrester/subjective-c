import test from "node:test";
import assert from "node:assert/strict";
import { MockLanguageModelV4 } from "ai/test";
import { proposeJourney } from "./propose.js";
import orbit from "../orbit/subjective.config.js";

function propose(value) {
  return proposeJourney({
    config: orbit.adaptation,
    request: "fresh air then a meal",
    model: new MockLanguageModelV4({
      doGenerate: async () => ({
        content: [{ type: "text", text: JSON.stringify(value) }],
        finishReason: { unified: "stop" },
        usage: { inputTokens: {}, outputTokens: {} },
        warnings: []
      })
    })
  });
}

test("AI SDK structured output can propose, abstain or fail validation", async () => {
  const plan = { steps: ["outdoors", "north-beach"] };
  assert.deepEqual(await propose(plan), plan);
  assert.equal(await propose({ steps: [] }), null);
  await assert.rejects(propose({ steps: ["invented"] }));
  await assert.rejects(propose({ ...plan, html: "<button>" }));
});
