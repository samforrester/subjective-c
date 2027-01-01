import { allocateOrders } from "./allocate.js";
// Daily buckets oldest first. Only complete UTC days enter the forecast.
const day = 86400000;
export function windowEnd(now) {
  return Math.floor(now / day) * day;
}
export function salesHistory(orders, now) {
  const result = new Map(),
    start = windowEnd(now) - 56 * day;
  for (const order of orders) {
    if (
      order.test ||
      order.cancelledAt ||
      !["PAID", "PARTIALLY_REFUNDED"].includes(order.displayFinancialStatus)
    )
      continue;
    const index = Math.floor((Date.parse(order.processedAt) - start) / day);
    if (!Number.isInteger(index) || index < 0 || index >= 56) continue;
    if (order.lineItems.pageInfo.hasNextPage)
      throw Error("Incomplete sales history. Order exceeds 100 lines.");
    for (const line of order.lineItems.nodes) {
      if (!line.variant) continue;
      const id = line.variant.id;
      if (!result.has(id)) result.set(id, Array(56).fill(0));
      result.get(id)[index] += line.currentQuantity;
    }
  }
  return result;
}
export function settings(options) {
  const { goal, leadDays, bufferDays, seasonPercent } = options;
  if (!["availability", "revenue", "profit"].includes(goal))
    throw Error("Choose availability, revenue or profit.");
  for (const [n, min, max] of [
    [leadDays, 1, 90],
    [bufferDays, 0, 30],
    [seasonPercent, 10, 300],
  ]) {
    if (!Number.isInteger(n) || n < min || n > max) throw Error("Invalid forecast settings.");
  }
  return options;
}
export function forecast(history, options) {
  settings(options);
  if (history.length !== 56 || !history.every((n) => Number.isSafeInteger(n) && n >= 0))
    throw Error("Expected 56 daily unit counts.");
  // Recent four weeks carry twice the weight. Smooth sparse weekdays towards the overall daily rate.
  const weekdays = Array(7).fill(0);
  history.forEach((units, i) => (weekdays[i % 7] += (units * (i < 28 ? 1 : 2)) / 12));
  const daily = weekdays.reduce((a, b) => a + b, 0) / 7;
  const demand = Array.from(
    { length: Math.max(28, options.leadDays + options.bufferDays) },
    (_, i) => ((weekdays[i % 7] * 0.75 + daily * 0.25) * options.seasonPercent) / 100,
  );
  const units = (days) => Math.ceil(demand.slice(0, days).reduce((a, b) => a + b, 0) - 1e-9) || 0;
  return {
    daily: (daily * options.seasonPercent) / 100,
    lead: units(options.leadDays),
    need: units(options.leadDays + options.bufferDays),
    month: units(28),
  };
}
export function direct(rows, history, options, budget, incoming = new Map()) {
  settings(options);
  if (!Number.isSafeInteger(budget) || budget < 0) throw Error("Invalid buying budget.");
  const decisions = rows.map((r) => {
    const f = forecast(history.get(r.id) ?? Array(56).fill(0), options);
    const target = Math.max(options.target, f.need);
    const inbound = incoming.get(r.id) || 0;
    const shortage = r.stock === null ? 0 : Math.max(0, target - r.stock - inbound);
    const cover = f.daily > 0 && r.stock !== null ? Math.max(0, r.stock) / f.daily : null;
    // Inbound and new orders arrive at the end of lead time. Cap expected
    // sales of new units at the following four weeks of unmet demand.
    const sellable = r.stock === null ? 0 : Math.max(0, f.month - Math.max(0, r.stock - f.lead) - inbound);
    const unitProfit = r.cost === null ? null : r.price - r.cost;
    const score =
      options.goal === "availability"
        ? 1 / (1 + (cover ?? 1e6))
        : f.daily * (options.goal === "revenue" ? r.price : Math.max(0, unitProfit ?? 0));
    return { ...r, ...f, target, inbound, shortage, sellable, cover, score, order: 0 };
  });
  const method = allocateOrders(decisions, options.goal, budget);
  const totals = {
    spend: 0,
    addedRevenue: 0,
    addedProfit: 0,
    units: 0,
    unfunded: 0,
    revenue: 0,
    grossProfit: 0,
    unknownCostUnits: 0,
    atRisk: 0,
  };
  for (const r of decisions) {
    totals.spend += r.cost * r.order;
    totals.units += r.order;
    const sold = Math.min(r.order, r.sellable);
    totals.addedRevenue += sold * r.price;
    totals.addedProfit += sold * (r.price - r.cost);
    totals.unfunded += r.shortage - r.order;
    if (r.stock === null) continue;
    if (r.stock < r.lead) totals.atRisk++;
    const units = Math.min(Math.max(0, r.stock), r.month);
    totals.revenue += units * r.price;
    if (r.cost === null) totals.unknownCostUnits += units;
    else totals.grossProfit += units * (r.price - r.cost);
  }
  return { decisions, totals, method };
}

// Shopify applies moves sequentially. Preserve the relative order of ties.
export function merchandising(ids, decisions) {
  const scores = new Map();
  for (const r of decisions) {
    const score = r.stock === null ? -1 : r.stock <= 0 ? -2 : r.score;
    scores.set(r.productId, Math.max(scores.get(r.productId) ?? -Infinity, score));
  }
  const ranked = ids.slice().sort((a, b) => (scores.get(b) ?? -3) - (scores.get(a) ?? -3));
  const current = ids.slice(),
    moves = [];
  ranked.forEach((id, i) => {
    const j = current.indexOf(id);
    if (j === i) return;
    current.splice(j, 1);
    current.splice(i, 0, id);
    moves.push({ id, newPosition: String(i) });
  });
  return { ranked, moves };
}
