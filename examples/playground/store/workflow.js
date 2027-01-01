import { planJourney } from "@subjective-c/core";

const catalog = [
  ["today", "Daily brief", "today overview owner executive morning summary", { mode: "Today" }],
  [
    "inventory",
    "Check stock",
    "stock stockouts shortages inventory buyer replenish restock",
    { mode: "Replenish" },
  ],
  [
    "availability",
    "Protect availability",
    "availability coverage cover",
    { mode: "Forecast", objective: "availability", lens: "merchandising" },
  ],
  [
    "profit",
    "Maximize profit",
    "profit profitability earnings",
    { mode: "Forecast", objective: "profit", lens: "executive" },
  ],
  [
    "revenue",
    "Maximize revenue",
    "revenue sales turnover",
    { mode: "Forecast", objective: "revenue", lens: "executive" },
  ],
  ["stress", "Stress test", "finance downside stress risk cfo", { mode: "Forecast", lens: "finance" }],
  [
    "growth",
    "Find a product to feature",
    "growth promotion feature campaign",
    { mode: "Forecast", lens: "growth" },
  ],
  ["pricing", "Set prices", "pricing markdown discount margin sale surplus", { mode: "Pricing" }],
  [
    "storefront",
    "Preview storefront",
    "storefront shelf shopper browse preview customer store",
    { mode: "Storefront", interest: "featured" },
  ],
  ["savings", "Biggest savings first", "savings deals bargains", { mode: "Storefront", interest: "savings" }],
  [
    "cheap",
    "Lowest price first",
    "cheap affordable cheapest lowest",
    { mode: "Storefront", interest: "price" },
  ],
];
const config = {
  intents: catalog.map(([id, label, words]) => ({ id, label: id, keywords: words.split(" ") })),
};
const forecastFields = ["lead", "buffer", "season"];
const rates = {
  discount: [0, 80],
  margin: [0, 90],
  target: [0, 100],
  lead: [1, 90],
  buffer: [0, 30],
  season: [10, 300],
};
const labels = {
  target: "Target",
  lead: "Lead time",
  buffer: "Buffer",
  season: "Seasonal demand",
  discount: "Markdown",
  margin: "Margin floor",
};
const fields = [
  [
    "budget",
    /\$((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?![\da-z.,])|\bbudget\s+(?:of\s+)?(\d+(?:\.\d{1,2})?)(?![\da-z.,])/gi,
  ],
  ["lead", /\blead(?: time)?\s+(?:of\s+)?(\d+)\s*(?:days?)?\b|\b(\d+)[ -]days? lead(?: time)?\b/gi],
  ["buffer", /\bbuffer\s+(?:of\s+)?(\d+)\s*(?:days?)?\b|\b(\d+)[ -]days? buffer\b/gi],
  ["target", /\btarget(?: stock)?\s+(?:of\s+)?(\d+)\s*(?:units?)?\b/gi],
  ["season", /\b(?:seasonal demand|demand)\s+(?:at\s+)?(\d+)%/gi],
  ["margin", /\bmargin(?: floor)?\s+(?:of\s+)?(\d+)%|\b(\d+)% margin(?: floor)?\b/gi],
  ["discount", /\b(?:discount|markdown)\s+(?:of\s+|by\s+)?(\d+)%|\b(\d+)% (?:off|discount|markdown)\b/gi],
];
export function compileStoreRoute(input, hasSales) {
  if (typeof input !== "string" || input.length > 480) throw Error("Use a brief of at most 480 characters.");
  if (
    /\b(send|publish|delete|execute|place|purchase|charge|refund|cancel|ship|submit|deploy|don't|never|not|without|no)\b/i.test(
      input,
    )
  )
    throw Error("Describe a positive simulation. Live changes and exclusions are not supported.");
  const clauses = input.trim().split(/\s*(?:\bthen\b|→|\bfollowed by\b|\bafter that\b)\s*/i);
  if (clauses.length > 5) throw Error("Use up to five steps.");
  return clauses.map((clause, index) => {
    const error = (msg) => {
      throw Error("Step " + (index + 1) + ". " + msg);
    };
    if (/[+-]\s*\$?\d/.test(clause)) error("Use unsigned values.");
    const patch = {},
      notes = [];
    let rest = clause.replace(/,\s*$/, "").trim();
    for (const [key, pattern] of fields) {
      rest = rest.replace(pattern, (_, a, b) => {
        if (key in patch) error("Specify " + key + " once.");
        const n = Number((a ?? b).replaceAll(",", ""));
        if (key === "budget") {
          if (n > 1e9) error("Budget exceeds the simulator limit.");
          patch.budget = String(n);
          notes.push("$" + n.toLocaleString("en-US") + " budget");
        } else {
          const [min, max] = rates[key];
          if (key === "season" && n % 5) error("Use 5% increments for demand.");
          if (n < min || n > max) error(labels[key] + " must be " + min + "–" + max + ".");
          patch[key] = n;
          notes.push(
            labels[key] +
              " " +
              n +
              (["lead", "buffer"].includes(key) ? " days" : key === "target" ? " units" : "%"),
          );
        }
        return " ";
      });
    }
    if (/[\d%$]|[+-]\s*$/.test(rest)) error("Check numbers and units. Try $1,500 or 20% off.");
    if (/\bsurplus\b/i.test(rest)) {
      patch.surplus = true;
      notes.push("Surplus only");
    }
    const pricing = "margin" in patch || "discount" in patch || patch.surplus;
    if ("discount" in patch && !patch.surplus) {
      patch.surplus = false;
      notes.push("All variants");
    }
    if (pricing) rest += " pricing";
    rest = rest.replace(/\bstorefront\b/gi, "shelf");
    const words = rest.toLowerCase().match(/[a-z]+/g) ?? [];
    const matches = config.intents.filter((intent) => intent.keywords.some((k) => words.includes(k)));
    const id =
      matches.length === 1
        ? planJourney(words.filter((w) => matches[0].keywords.includes(w)).join(" "), config)?.steps[0]
        : null;
    if (!id) error("Choose one goal, such as profit, check stock or preview storefront.");
    const [, label, , defaults] = catalog.find(([key]) => key === id);
    if (defaults.mode === "Forecast" && !hasSales)
      error("Forecasting needs sales history. Load daily sales or sync with Shopify.");
    if (pricing && defaults.mode !== "Pricing") error("Put price adjustments in a separate step.");
    if (forecastFields.some((k) => k in patch) && defaults.mode !== "Forecast")
      error("Use lead time, buffer and demand in a forecast step.");
    if ("budget" in patch && !["Forecast", "Replenish", "Today"].includes(defaults.mode))
      error("Set a buying budget in a forecast or restock step.");
    return { id, label, notes, patch: { ...defaults, ...patch } };
  });
}
export const routes = [
  "Maximize profit with $1,500 then check stock then preview the storefront",
  "20% off surplus only with a 35% margin then biggest savings first",
  "Protect availability with a 21-day lead time and $2,000 then stress test",
  "Check stock with target 18 and a $900 budget then preview storefront",
];
