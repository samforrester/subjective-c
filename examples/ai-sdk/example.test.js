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

test("the playground endpoint sends the model only the goal and catalog and returns validated steps", async () => {
  const { playground } = await import("../playground/server.js");
  const { once } = await import("node:events");
  let received;
  const model = new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      received = JSON.stringify(prompt);
      return {
        content: [{ type: "text", text: '{"steps":["focus","search"]}' }],
        finishReason: { unified: "stop" },
        usage: { inputTokens: {}, outputTokens: {} },
        warnings: []
      };
    }
  });
  const server = playground({ propose: options => proposeJourney({ ...options, model }) });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  try {
    const response = await fetch(origin + "/api/propose", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ source: "# PrivateStudio\nSearch projects.\n## Records\n- PrivateRecord", goal: "mobile then search" })
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { steps: ["focus", "search"] });
    assert.match(received, /mobile then search/);
    assert.doesNotMatch(received, /PrivateStudio|PrivateRecord/);
  } finally {
    server.close();
  }
});
