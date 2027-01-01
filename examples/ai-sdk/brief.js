import { generateText, isStepCount, jsonSchema, tool, Output } from "ai";
import { goals } from "../shopify/review.js";

const descriptions = {
  executive: "Compare all three buying plans and previous predicted versus observed unit sales.",
  finance: "Inspect available cash, cost coverage and a 25 percent demand decline.",
  merchandising: "Check supplier lead time and variants exposed to stockouts before delivery.",
  growth: "Check whether there is a profitable, stocked candidate for a merchandising test.",
  experience: "Inspect the storefront's in-stock and sold-out counts.",
};
const schema = jsonSchema({
  type: "object",
  additionalProperties: false,
  required: ["goal", "rationale", "experiment", "risk"],
  properties: {
    goal: { type: "string", enum: [...goals, "hold"] },
    rationale: { type: "string" },
    experiment: { type: "string" },
    risk: { type: "string" },
  },
});

export async function brief({ model, review, abortSignal = AbortSignal.timeout(45000) }) {
  const consulted = new Set();
  const tools = Object.fromEntries(
    Object.entries(descriptions).map(([name, description]) => [
      name,
      tool({
        description,
        inputSchema: jsonSchema({ type: "object", properties: {}, additionalProperties: false }),
        execute: async () => {
          consulted.add(name);
          return review[name];
        },
      }),
    ]),
  );
  const result = await generateText({
    model,
    tools,
    abortSignal,
    maxRetries: 0,
    maxOutputTokens: 700,
    stopWhen: isStepCount(6),
    output: Output.object({ schema }),
    prepareStep: ({ stepNumber }) => {
      const unused = Object.keys(tools).filter((k) => !consulted.has(k));
      if (stepNumber >= 5 || !unused.length) return { toolChoice: "none" };
      return { toolChoice: "required", activeTools: unused };
    },
    system:
      "You advise a merchant. Read all five tools, then choose a plan or hold. Money is USD cents. Results are estimates. Profit and revenue describe incremental sales over the four weeks following delivery. Call out uncertainty. Give one measurable experiment. Never claim a change was executed.",
    prompt:
      "Review the next buying cycle. Respect the selected business priority and explain the cost of choosing it.",
  });
  if (consulted.size !== 5) throw Error("Incomplete review. No recommendation.");
  const output = result.output;
  if (
    ![...goals, "hold"].includes(output.goal) ||
    !["experiment", "rationale", "risk"].every((k) => typeof output[k] === "string" && output[k].trim())
  )
    throw Error("Invalid recommendation.");
  return { consulted: [...consulted], ...output };
}
