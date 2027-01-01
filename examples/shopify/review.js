import { direct, windowEnd } from "./director.js";

export const goals = ["availability", "profit", "revenue"];
const day = 86400000;

// Preserve the original projection. Re-evaluate the same order quantities under
// a demand shock instead of giving the plan advance knowledge of the shock.
function stress(decisions, multiplier) {
  let profit = 0,
    unsold = 0;
  for (const r of decisions) {
    if (!r.order) continue;
    const left = Math.max(0, r.stock - Math.floor(r.lead * multiplier)) + r.inbound;
    const sold = Math.min(r.order, Math.max(0, Math.floor(r.month * multiplier) - left));
    profit += sold * (r.price - r.cost);
    unsold += r.order - sold;
  }
  return { profit, unsold };
}

export function recommend(plans) {
  return plans.slice().sort((a, b) => b.profit - a.profit || a.spend - b.spend)[0];
}

export function review(rows, history, options, budget, incoming, choose) {
  const variants = goals.map((goal) => ({
    goal,
    ...direct(rows, history, { ...options, goal }, budget, incoming),
  }));

  const plans = variants.map(({ goal, method, totals, decisions }) => ({
    goal,
    method,
    spend: totals.spend,
    units: totals.units,
    revenue: totals.addedRevenue,
    profit: totals.addedProfit,
    unfunded: totals.unfunded,
    downside: stress(decisions, 0.75),
  }));
  const goal = choose ? choose(plans, options.goal) : options.goal;
  const selected = variants.find((v) => v.goal === goal);
  const { decisions } = selected;
  const feature = decisions
    .filter((r) => r.stock > r.lead && r.cost !== null && r.price > r.cost && r.daily > 0)
    .sort((a, b) => b.daily * (b.price - b.cost) - a.daily * (a.price - a.cost))[0];
  const urgent = decisions
    .filter((r) => r.cover !== null && r.cover < options.leadDays)
    .sort((a, b) => a.cover - b.cover || b.daily - a.daily);
  const unknown = decisions.filter((r) => r.stock === null || r.cost === null).length;
  const tools = {
    executive: { selected: goal, plans },
    finance: {
      limit: budget === Number.MAX_SAFE_INTEGER ? null : budget,
      unknown,
      downside: stress(decisions, 0.75),
    },
    merchandising: { atRisk: urgent.length, first: urgent[0]?.index ?? null, leadDays: options.leadDays },
    growth: { feature: feature?.index ?? null, spare: feature ? feature.stock - feature.lead : 0 },
    experience: {
      soldOut: decisions.filter((r) => r.stock !== null && r.stock <= 0).length,
      inStock: decisions.filter((r) => r.stock > 0).length,
    },
  };
  return { ...selected, tools };
}

// Score matured projections once against the following 28 complete days.
// Store variant IDs and aggregate unit counts only, never order records.
export function learn(memory, now, history, decisions) {
  const today = windowEnd(now);
  if (memory.start !== undefined) {
    const age = (today - memory.start) / day;
    if (age >= 28 && age <= 56) {
      let observed = 0;
      const ids = new Set(memory.ids);
      for (const [id, series] of history) {
        if (ids.has(id)) observed += series.slice(56 - age, 84 - age).reduce((a, b) => a + b, 0);
      }
      memory.last = { start: memory.start, predicted: memory.predicted, observed };
    }
    if (age < 28) return memory.last ?? null;
  }
  memory.start = today;
  memory.ids = decisions.map((r) => r.id);
  memory.predicted = decisions.reduce((total, r) => total + r.month, 0);
  return memory.last ?? null;
}
