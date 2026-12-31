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

export async function run({ api, config, state, save, apply = false, jobs = [], receipts = [] }) {
  const rules = policy(config, api.domain);
  const shop = await api.shop();
  if (state.shopId && state.shopId !== shop.id) throw Error("State belongs to another shop.");
  if (state.pending)
    throw Error("Unresolved write. Reconcile pending action against Shopify before resuming.");
  state.shopId = shop.id;
  state.prices ??= {};
  state.shipped ??= {};
  state.received ??= {};
  let variants = (await api.catalog()).filter((v) => v.product.status === "ACTIVE");
  variants.forEach(record);
  const queue = rules.orders ? await api.orders() : [];
  const report = {
    shop: api.domain,
    at: new Date().toISOString(),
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
  const restock = allocate(plan(rows, rules), rules.budgetCents);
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
    const [sale] = plan([{ ...r, price: baseline }], rules);
    const next = r.cost !== null && r.stock !== null && r.stock > rules.target ? sale.next : baseline;
    if (next === r.price) continue;
    const action = {
      type: next === baseline ? "restore" : "price",
      id: r.id,
      product: v.product.id,
      from: r.price,
      to: next,
      baseline,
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
  return report;
}
