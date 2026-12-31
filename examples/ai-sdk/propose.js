import { generateText, jsonSchema, Output } from "ai";
import { journeySchema, validateJourney } from "@subjective-c/core";

// Server only. The host supplies its model and its trusted, public intent catalog.
export async function proposeJourney({ model, config, request, abortSignal }) {
  if (typeof request !== "string" || !request.trim() || request.length > 1024) {
    throw new TypeError("Provide a goal of up to 1024 characters.");
  }
  const schema = journeySchema(config);
  // Empty means abstain. It must never reach the renderer as a proposal.
  schema.properties.steps.minItems = 0;
  const catalog = config.intents.map(({ id, label, description }) => ({ id, label, description }));
  const { output } = await generateText({
    model,
    abortSignal,
    maxRetries: 0,
    output: Output.object({ schema: jsonSchema(schema) }),
    system: [
      "Match the requested sequence to these public intent IDs, preserving order.",
      "Return empty steps for ambiguous, unsupported or over-five-step requests.",
      JSON.stringify(catalog)
    ].join("\n"),
    prompt: request
  });
  if (Array.isArray(output?.steps) && output.steps.length === 0) return null;
  return validateJourney(output, config);
}
