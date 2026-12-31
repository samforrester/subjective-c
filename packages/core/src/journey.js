import { normalizeAdaptationConfig, createVisitorModel, observeVisitorSignal } from "./adaptation.js";

const LIMIT = 5;

// Shared vocabulary for local planning and server-side structured output.
export function journeySchema(input) {
  const config = normalizeAdaptationConfig(input);
  if (!config.enabled) throw new TypeError("Journeys require enabled adaptation intents.");
  return {
    type: "object", additionalProperties: false, required: ["steps"],
    properties: {
      steps: {
        type: "array", minItems: 1, maxItems: LIMIT,
        items: { type: "string", enum: config.intents.map(({ id }) => id) }
      }
    }
  };
}

// Copy only validated IDs. Content, interpretation and actions stay host-owned.
export function validateJourney(value, input) {
  const { items } = journeySchema(input).properties.steps;
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).length !== 1 || !Object.hasOwn(value, "steps") ||
      !Array.isArray(value.steps) || !value.steps.length || value.steps.length > LIMIT) {
    throw new TypeError("Expected a journey with one to five steps.");
  }
  const steps = Array.from(value.steps);
  if (steps.some(id => !items.enum.includes(id))) throw new TypeError("Unknown journey intent.");
  return Object.freeze({ steps: Object.freeze(steps) });
}

// Abstain on incomplete or ambiguous instructions. Score each clause independently
// so yesterday's preference cannot turn today's dinner into another hike.
export function planJourney(text, input) {
  const config = normalizeAdaptationConfig(input);
  if (!config.enabled || typeof text !== "string" || text.length > 1024) return null;
  const clauses = text.split(/\b(?:then|followed by|after that)\b|→/i);
  if (clauses.length > LIMIT) return null;
  const steps = [];
  const initial = createVisitorModel(config);
  for (const clause of clauses) {
    const result = observeVisitorSignal(initial, { kind: "search", text: clause }, config);
    const scores = Object.values(result.scores);
    if (!scores[0] || scores[0] === scores[1]) return null;
    steps.push(result.intent);
  }
  return validateJourney({ steps }, config);
}
