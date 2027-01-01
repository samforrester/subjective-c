import { todayPolicy, tuneHistory, choosePlan, surplusDiscount } from "./today.js";
import { randomUUID } from "node:crypto";
import { review, learn } from "./review.js";
import { settings, merchandising } from "./director.js";
import { confirmation, pipeline } from "./supplier.js";
import { isDeepStrictEqual as same } from "node:util";
import { record } from "./admin.js";
import { plan, allocate } from "../playground/store/catalog.js";

export function policy(input, domain) {
  if (input.shop !== domain) throw Error("Policy shop must match SHOPIFY_SHOP.");
  for (const [key, max] of Object.entries({
    discount: 80,
    margin: 90,
    target: 100,
    budgetCents: 1000000000,
    maxWrites: 100,
  })) {
    if (!Number.isInteger(input[key]) || input[key] < 0 || input[key] > max)
      throw Error("Invalid policy field " + key);
  }
  for (const key of ["pricing", "orders", "fulfillment"])
    if (typeof input[key] !== "boolean") throw Error("Specify " + key + " as a boolean.");
  if (typeof input.receiving !== "boolean") throw Error("Specify receiving as a boolean.");
  if (input.fulfillment && !input.orders) throw Error("Fulfillment requires order monitoring.");
  if (input.forecast) settings(input.forecast);
  if (input.collection && (!input.forecast || !/^gid:\/\/shopify\/Collection\/\d+$/.test(input.collection)))
    throw Error("Use a Shopify collection GID with forecasting.");
  if (
    input.purchasing &&
    (!input.forecast ||
      !Number.isInteger(input.purchasing.monthlyCents) ||
      input.purchasing.monthlyCents < 1 ||
      input.purchasing.monthlyCents > 1000000000)
  )
    throw Error("Set a monthly purchasing limit with forecasting.");
  return input;
}

function disposition(order) {
  if (order.test || order.closed || order.cancelledAt || order.displayFinancialStatus !== "PAID")
    return "Review payment or order status";
  if (order.risk?.recommendation !== "ACCEPT") return "Review risk";
  if (!["UNFULFILLED", "PARTIALLY_FULFILLED"].includes(order.displayFulfillmentStatus))
    return "Review fulfillment status";
  return "Awaiting dispatch";
}
export function dispatch(order, job) {
  if (!order || order.id !== job.orderId || disposition(order) !== "Awaiting dispatch")
    throw Error("Order is not eligible.");
  const group = order.fulfillmentOrders.nodes.find((f) => f.id === job.id);
  if (
    !group ||
    group.updatedAt !== job.updatedAt ||
    group.status !== "OPEN" ||
    !group.supportedActions.some((s) => s.action === "CREATE_FULFILLMENT") ||
    group.lineItems.pageInfo.hasNextPage
  )
    throw Error("Stale, incomplete or held fulfillment order.");
  const lines = group.lineItems.nodes
    .filter((l) => l.remainingQuantity > 0)
    .map((l) => ({ id: l.id, quantity: l.remainingQuantity }));
  if (
    !lines.length ||
    !same(lines, job.lines) ||
    job.dispatched !== true ||
    ![job.number, job.company].every((s) => typeof s === "string" && s.trim().length > 0 && s.length <= 100)
  )
    throw Error("Shipment requires exact lines and confirmed tracking.");
  return job;
}

export async function run({
  api,
  config,
  state,
  save,
  apply = false,
  jobs = [],
  receipts = [],
  supplier,
  purchase = false,
  now = Date.now(),
}) {
  const base = policy(config, api.domain);
  const today = config.today === undefined ? null : todayPolicy(base, config.today);
  const rules = today ? policy(today.rules, api.domain) : base;
  const shop = await api.shop();
  if (state.shopId && state.shopId !== shop.id) throw Error("State belongs to another shop.");
  if (state.pending)
    throw Error("Unresolved write. Reconcile pending action against Shopify before resuming.");
  state.shopId = shop.id;
  state.prices ??= {};
  state.shipped ??= {};
  state.received ??= {};
  state.purchases ??= {};
  if (purchase && !(rules.purchasing && apply && supplier))
    throw Error("Purchasing requires policy, supplier and apply mode.");
  const month = new Date(now).toISOString().slice(0, 7);
  const history = rules.forecast ? await api.sales(now) : null;
  if (rules.forecast && !(history instanceof Map)) throw Error("Missing sales history.");
  if (supplier) {
    for (const po of Object.values(state.purchases)) {
      if (["accepted", "shipped"].includes(po.status)) {
        const updated = confirmation(po, await supplier.track(po.id));
        if (apply) {
          state.purchases[po.id] = updated;
          await save(state);
        }
      }
    }
  }
  let variants = (await api.catalog()).filter((v) => v.product.status === "ACTIVE");
  variants.forEach(record);
  const queue = rules.orders ? await api.orders() : [];
  const report = {
    shop: api.domain,
    at: new Date(now).toISOString(),
    apply,
    variants: variants.length,
    actions: [],
    exceptions: [],
    orders: queue.map((o) => ({ id: o.id, name: o.name, status: disposition(o) })),
  };
  let written = 0;
  async function execute(action, operation, commit) {
    report.actions.push(action);
    if (!apply) {
      action.status = "proposed";
      return;
    }
    if (written >= rules.maxWrites) {
      action.status = "deferred";
      return;
    }
    state.pending = action;
    await save(state);
    const result = await operation();
    commit(result);
    delete state.pending;
    action.status = "verified";
    await save(state, action);
    written++;
  }
  if (rules.fulfillment) {
    for (const job of jobs) {
      if (state.shipped[job.id]) continue;
      try {
        dispatch(await api.shipments(job.orderId), job);
      } catch (error) {
        report.exceptions.push({ id: job.id, reason: error.message });
        continue;
      }
      await execute(
        { type: "fulfill", id: job.id, order: job.orderId },
        () => api.ship(job),
        (id) => {
          state.shipped[job.id] = id;
        },
      );
    }
  }
  if (rules.receiving) {
    const eligible = new Set(variants.filter((v) => v.inventoryItem.tracked).map((v) => v.inventoryItem.id));
    const seen = new Set();
    for (const receipt of receipts) {
      const { id, inventoryItemId, locationId, units, confirmed } = receipt;
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id) ||
        !/^gid:\/\/shopify\/Location\/\d+$/.test(locationId) ||
        !eligible.has(inventoryItemId) ||
        !Number.isInteger(units) ||
        units < 1 ||
        units > 100000 ||
        confirmed !== true ||
        seen.has(id)
      ) {
        report.exceptions.push({ id, reason: "Invalid, duplicate or unconfirmed receipt" });
        continue;
      }
      const ordered = Object.values(state.purchases)
        .flatMap((po) => po.lines)
        .find((line) => line.receiptId === id);
      if (ordered && (ordered.inventoryItemId !== inventoryItemId || ordered.units !== units)) {
        report.exceptions.push({ id, reason: "Receipt differs from supplier line" });
        continue;
      }
      seen.add(id);
      const action = { type: "receive", id, inventoryItemId, locationId, units };
      if (state.received[id]) {
        if (!same(state.received[id], action))
          report.exceptions.push({ id, reason: "Receipt ID reused with different contents" });
        continue;
      }
      await execute(
        action,
        () => api.receive(action),
        () => {
          state.received[id] = { ...action };
        },
      );
    }
    if (report.actions.some((a) => a.type === "receive" && a.status === "verified")) {
      variants = (await api.catalog()).filter((v) => v.product.status === "ACTIVE");
      report.variants = variants.length;
    }
  }
  const rows = variants.map(record);
  const { spent, inbound } = pipeline(state.purchases, state.received, month);
  const available = rules.purchasing
    ? Math.min(rules.budgetCents, Math.max(0, rules.purchasing.monthlyCents - spent))
    : rules.budgetCents;
  if (rules.purchasing) {
    const counts = new Map();
    for (const r of rows) counts.set(r.sku, 1 + (counts.get(r.sku) || 0));
    for (const r of rows) {
      const v = variants[r.index];
      const tagged = v.product.tags.includes("sc:buy");
      r.buyable = tagged && Boolean(r.sku.trim() && counts.get(r.sku) === 1 && r.cost && v.inventoryItem.id);
      if (tagged && !r.buyable)
        report.exceptions.push({
          id: r.id,
          reason: "Purchasing requires a unique SKU, inventory ID and positive cost",
        });
    }
  }
  const adaptation = today ? tuneHistory(rows, history) : null;
  const forecast = history
    ? review(
        rows,
        adaptation?.tuned ?? history,
        { ...rules.forecast, target: rules.target },
        available,
        inbound,
        today ? (plans, goal) => choosePlan(today.strategy, plans, goal) : undefined,
      )
    : null;
  const restock =
    forecast?.decisions ??
    allocate(
      plan(rows, rules).map((r) => ({
        ...r,
        order: r.order === null ? null : Math.max(0, r.order - (inbound.get(r.id) || 0)),
      })),
      available,
    );
  if (forecast) {
    report.forecast = forecast;
    if (today)
      report.today = {
        steps: today.steps.map(({ id, patch }) => ({ id, patch })),
        strategy: today.strategy,
        selected: forecast.goal,
        budgetCents: available,
        forecast: { ...rules.forecast, goal: forecast.goal },
        target: rules.target,
        discount: rules.discount,
        margin: rules.margin,
        adaptiveSale: today.adaptiveSale,
        adaptations: adaptation.changes,
        feature: forecast.decisions.find((r) => r.index === forecast.tools.growth.feature)?.id ?? null,
      };
    const memory = structuredClone(state.outcomes ?? {});
    forecast.tools.executive.previous = learn(memory, now, history, forecast.decisions);
    if (apply && memory.start !== state.outcomes?.start) {
      state.outcomes = memory;
      await save(state);
    }
  }
  report.reorder = restock.filter((r) => r.order > 0);
  report.spend = report.reorder.reduce((n, r) => n + r.order * r.cost, 0);
  for (const r of rows) {
    const v = variants[r.index],
      prior = state.prices[r.id];
    if (r.stock === null || r.cost === null)
      report.exceptions.push({ id: r.id, reason: "Missing stock or unit cost" });
    if (!rules.pricing || !v.product.tags.includes("sc:manage")) continue;
    if (prior && prior.applied !== r.price) {
      report.exceptions.push({ id: r.id, reason: "Merchant price changed" });
      continue;
    }
    const baseline = prior?.baseline ?? r.price;
    const demand = restock[r.index];
    const discount = today?.adaptiveSale ? surplusDiscount(demand, rules.discount) : rules.discount;
    const [sale] = plan([{ ...r, price: baseline }], { ...rules, discount });
    const next =
      r.cost !== null && r.stock !== null && r.stock > (restock[r.index].target ?? rules.target)
        ? sale.next
        : baseline;
    if (next === r.price) continue;
    const action = {
      type: next === baseline ? "restore" : "price",
      id: r.id,
      product: v.product.id,
      from: r.price,
      to: next,
      baseline,
      ...(today ? { discount, target: demand.target, stock: r.stock, monthlyDemand: demand.month } : {}),
    };
    if (apply && written < rules.maxWrites && !same(v, await api.variant(r.id))) {
      report.exceptions.push({ id: r.id, reason: "Variant changed during run" });
      continue;
    }
    await execute(
      action,
      async () => {
        await api.setPrice(v.product.id, r.id, next);
        const actual = await api.variant(r.id);
        if (actual?.id !== r.id || record(actual, 0).price !== next)
          throw Error("Price verification failed.");
      },
      () => {
        if (next === baseline) delete state.prices[r.id];
        else state.prices[r.id] = { baseline, applied: next };
      },
    );
  }
  if (rules.collection) {
    const id = rules.collection;
    const original = await api.collection(id);
    const promote = today?.steps.some((s) => s.id === "growth");
    const rankedRows = promote
      ? restock.map((r) => ({
          ...r,
          score: r.stock > r.lead && r.cost !== null ? Math.max(0, r.price - r.cost) * r.daily : 0,
        }))
      : restock;
    const { ranked, moves } = merchandising(original, rankedRows);
    if (moves.length)
      await execute(
        { type: "merchandise", id, original, ranked },
        async () => {
          if (!same(original, await api.collection(id))) throw Error("Collection changed during planning.");
          await api.arrange(id, moves);
          if (!same(ranked, await api.collection(id)))
            throw Error("Shopify collection order differs from the plan.");
        },
        () => {},
      );
  }
  if (rules.purchasing) {
    const lines = [];
    for (const r of report.reorder) {
      const variant = variants[r.index];
      lines.push({
        variantId: r.id,
        inventoryItemId: variant.inventoryItem.id,
        sku: r.sku,
        units: r.order,
        unitCents: r.cost,
        receiptId: randomUUID(),
      });
    }
    if (lines.length) {
      const po = {
        id: randomUUID(),
        shop: api.domain,
        month,
        currency: "USD",
        lines,
        totalCents: lines.reduce((sum, l) => sum + l.units * l.unitCents, 0),
      };
      const action = { type: "purchase", ...po };
      if (!purchase) report.actions.push({ ...action, status: "proposed" });
      else {
        for (const line of lines) {
          const live = await api.variant(line.variantId);
          const planned = variants.find((v) => v.id === line.variantId);
          if (
            !live ||
            live.inventoryQuantity !== planned.inventoryQuantity ||
            live.sku !== planned.sku ||
            !same(live.inventoryItem, planned.inventoryItem) ||
            live.product.status !== "ACTIVE" ||
            !live.product.tags.includes("sc:buy")
          )
            throw Error("Purchasing inputs changed. Refresh before ordering.");
        }
        await execute(
          action,
          async () => confirmation(po, await supplier.place(po)),
          (confirmed) => {
            state.purchases[po.id] = confirmed;
          },
        );
      }
    }
  }
  report.purchases = Object.values(state.purchases);
  return report;
}
