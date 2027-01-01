// Maximize incremental gross profit or revenue in cents. Quantities are whole units.
// Keep both memory and work bounded for unusually large catalogs or unscaled budgets.
function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}
export function allocateOrders(decisions, goal, budget) {
  const choices = [];
  for (const row of decisions) {
    row.order = 0;
    if (row.buyable === false || row.cost === null || row.stock === null || !row.shortage) continue;
    const value = goal === "profit" ? row.price - row.cost : row.price;
    const limit = goal === "availability" ? row.shortage : Math.min(row.shortage, row.sellable);
    if (!limit || (goal !== "availability" && value <= 0)) continue;
    if (!row.cost) {
      row.order = limit;
      continue;
    }
    const count = Math.min(limit, Math.floor(budget / row.cost));
    if (count) choices.push({ row, value, count, cost: row.cost });
  }
  let remaining = budget;
  function fill(items) {
    for (const { row, cost, count } of items) {
      row.order = Math.min(count, Math.floor(remaining / cost));
      remaining -= row.order * cost;
    }
  }
  if (goal === "availability") {
    fill(choices.sort((a, b) => b.row.score - a.row.score || b.row.shortage - a.row.shortage));
    return "cover";
  }
  const total = choices.reduce((n, c) => n + c.count * c.cost, 0);
  if (total <= budget) {
    fill(choices);
    return "exact";
  }
  const divisor = choices.reduce((n, c) => gcd(n, c.cost), 0);
  const capacity = Math.floor(budget / divisor);
  const batchCount = choices.reduce((n, c) => n + Math.floor(Math.log2(c.count)) + 1, 0);
  if (capacity > 500000 || capacity * batchCount > 8000000) {
    fill(choices.sort((a, b) => b.value / b.cost - a.value / a.cost || b.value - a.value));
    // Also consider the best single-SKU purchase when a large item barely misses fitting.
    const best = choices.reduce((x, y) => (x.value * x.count >= y.value * y.count ? x : y));
    if (best.value * best.count > choices.reduce((n, c) => n + c.row.order * c.value, 0)) {
      for (const c of choices) c.row.order = c === best ? c.count : 0;
    }
    return "approximate";
  }
  // Binary batches represent every permitted quantity. Descending capacities
  // prevent using a batch twice. Per-stage decisions preserve the winning path.
  const dp = new Float64Array(capacity + 1),
    stages = [];
  for (const { row, cost, value, count } of choices) {
    let left = count;
    for (let size = 1; left; size *= 2) {
      const units = Math.min(size, left);
      left -= units;
      const weight = units * (cost / divisor);
      const added = value * units;
      const used = new Uint8Array(capacity + 1);
      for (let j = capacity; j >= weight; j--) {
        const candidate = dp[j - weight] + added;
        if (candidate > dp[j]) {
          dp[j] = candidate;
          used[j] = 1;
        }
      }
      stages.push({ row, weight, units, used });
    }
  }
  let cursor = capacity;
  while (cursor > 0 && dp[cursor - 1] === dp[capacity]) cursor--;
  for (const { row, weight, units, used } of stages.reverse()) {
    if (used[cursor]) {
      row.order += units;
      cursor -= weight;
    }
  }
  return "exact";
}
