import { compileStoreRoute } from "../playground/store/workflow.js";
import { recommend } from "./review.js";

// A workflow supplies intent. Only the merchant's policy grants capabilities.
export function todayPolicy(input, brief) {
  if (!input.forecast) throw Error("Today requires a forecast policy.");
  const steps = compileStoreRoute(brief, true);
  const rules = structuredClone(input);
  const seen = new Set();
  for (const { patch } of steps) {
    for (const key of ["objective", "lead", "buffer", "season", "target", "margin", "discount", "budget"]) {
      if (!(key in patch)) continue;
      if (seen.has(key)) throw Error("Today needs one " + key + " per operator cycle.");
      seen.add(key);
    }
    if (patch.budget !== undefined) {
      const cents = Math.round(Number(patch.budget) * 100);
      if (cents > input.budgetCents) throw Error("Today budget exceeds policy.");
      rules.budgetCents = cents;
    }
    if (patch.mode === "Pricing") {
      if (!input.pricing || patch.discount > input.discount || patch.margin < input.margin)
        throw Error("Today pricing exceeds policy.");
      if (patch.discount && !patch.surplus) throw Error("Live markdowns require surplus only.");
      rules.discount = patch.discount ?? rules.discount;
      rules.margin = patch.margin ?? rules.margin;
    }
    if (patch.target !== undefined) {
      if (patch.target < input.target) throw Error("Today target is below policy.");
      rules.target = patch.target;
    }
    for (const [key, field] of Object.entries({
      objective: "goal",
      lead: "leadDays",
      buffer: "bufferDays",
      season: "seasonPercent",
    }))
      if (key in patch) rules.forecast[field] = patch[key];
  }
  const ids = steps.map((s) => s.id);
  const strategy = seen.has("objective")
    ? "explicit"
    : ids.includes("stress")
      ? "downside"
      : ids.includes("today")
        ? "owner"
        : "policy";
  const adaptiveSale = steps.some((s) => s.patch.surplus) && !seen.has("discount");
  return { rules, steps, strategy, adaptiveSale };
}

// Four rolling, out-of-sample week forecasts per SKU. Prefer the responsive
// window only when it beats the long baseline consistently on non-sparse data.
export function tuneHistory(rows, history) {
  const tuned = new Map(history);
  const changes = [];
  for (const { id } of rows) {
    const days = history.get(id);
    if (!days) continue;
    if (days.length !== 56 || !days.every((n) => Number.isSafeInteger(n) && n >= 0))
      throw Error("Expected 56 daily unit counts.");
    const weeks = Array.from({ length: 8 }, (_, i) =>
      days.slice(i * 7, i * 7 + 7).reduce((a, b) => a + b, 0),
    );
    let longError = 0,
      fastError = 0,
      wins = 0;
    for (let i = 4; i < 8; i++) {
      const average = weeks.slice(0, i).reduce((a, b, j) => a + b * (j < i - 4 ? 1 : 2), 0) / (i + 4);
      const fast = (weeks[i - 2] + weeks[i - 1]) / 2;
      const a = Math.abs(average - weeks[i]),
        b = Math.abs(fast - weeks[i]);
      longError += a;
      fastError += b;
      if (b < a) wins++;
    }
    if (wins >= 3 && fastError < longError * 0.8 && weeks.slice(4).reduce((a, b) => a + b, 0) >= 28) {
      const recent = days.slice(-14);
      tuned.set(id, [...recent, ...recent, ...recent, ...recent]);
      changes.push({ id, days: 14, longError, fastError, wins });
    }
  }
  return { tuned, changes };
}

export function choosePlan(strategy, plans, fallback) {
  if (strategy === "owner") return recommend(plans).goal;
  if (strategy === "downside")
    return plans
      .slice()
      .sort(
        (a, b) =>
          b.downside.profit - a.downside.profit || a.downside.unsold - b.downside.unsold || a.spend - b.spend,
      )[0].goal;
  return fallback;
}

// Ramp from no discount at the protected stock target to the policy ceiling
// at four extra weeks of sales. No projected demand means all surplus is excess.
export function surplusDiscount(row, ceiling) {
  if (row.stock === null || row.stock <= row.target) return 0;
  return Math.min(ceiling, Math.floor((ceiling * (row.stock - row.target)) / Math.max(1, row.month)));
}
