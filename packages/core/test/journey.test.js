import assert from "node:assert/strict";
import test from "node:test";
import { journeySchema, planJourney, validateJourney } from "../src/index.js";
import orbit from "../../../examples/orbit/subjective.config.js";

const config = orbit.adaptation;
test("Orbit resolves an ordered request with a fresh scoring window per step", () => {
  assert.deepEqual(planJourney("a sunset hike, then Italian dinner followed by dancing at a club", config),
    { steps: ["outdoors", "north-beach", "nightlife"] });
  assert.deepEqual(planJourney("family → hike → family", config).steps, ["family", "outdoors", "family"]);
});

test("abstain on missing, tied, oversized and disabled requests", () => {
  for (const text of ["", "hike then", "hike then xyz", "hike club", "hike then ".repeat(5) + "club", "hike ".repeat(250)]) {
    assert.equal(planJourney(text, config), null);
  }
  assert.equal(planJourney("hike", { ...config, enabled: false }), null);
});

test("provider output is a bounded immutable projection of the application catalog", () => {
  assert.deepEqual(journeySchema(config).properties.steps.items.enum, config.intents.map(x => x.id));
  for (const candidate of [null, {}, { steps: [] }, { steps: Array(1) }, { steps: ["unknown"] },
    { steps: ["family"], action: "delete" }, { steps: Array(6).fill("family") }]) {
    assert.throws(() => validateJourney(candidate, config), TypeError);
  }
  const proposal = { steps: ["family"] };
  const result = validateJourney(proposal, config);
  proposal.steps[0] = "unknown";
  assert.deepEqual(result.steps, ["family"]);
  assert.throws(() => result.steps.push("unknown"));
});

test("all six Orbit views feature canonical entries from the same catalog", () => {
  const catalog = new Map(orbit.data.catalog.map(item => [item.name, item]));
  assert.equal(catalog.size, orbit.data.catalog.length);
  for (const { id } of config.intents) {
    const layer = orbit.data.experiences[id] || orbit.data;
    for (const item of layer.items) assert.equal(catalog.get(item.name), item);
  }
});
