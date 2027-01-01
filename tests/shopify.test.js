import test from "node:test";
import assert from "node:assert/strict";
import { admin, snapshot } from "../examples/shopify/admin.js";
import { dispatch, run } from "../examples/shopify/operator.js";

const domain = "demo.myshopify.com";
const config = {
  shop: domain,
  pricing: true,
  receiving: false,
  discount: 20,
  margin: 30,
  target: 10,
  budgetCents: 16000,
  orders: true,
  fulfillment: true,
  maxWrites: 5,
};
const item = {
  id: "v",
  title: "Default Title",
  price: "100.00",
  sku: "123",
  inventoryQuantity: 20,
  updatedAt: "now",
  inventoryItem: { tracked: true, unitCost: { amount: "50.00", currencyCode: "USD" } },
  product: { id: "p", handle: "coat", title: "Coat", status: "ACTIVE", tags: ["sc:manage"] },
};
const group = {
  id: "fo",
  updatedAt: "today",
  status: "OPEN",
  supportedActions: [{ action: "CREATE_FULFILLMENT" }],
  lineItems: { pageInfo: { hasNextPage: false }, nodes: [{ id: "line", remainingQuantity: 2 }] },
};
const order = {
  id: "o",
  name: "#1",
  closed: false,
  cancelledAt: null,
  test: false,
  displayFinancialStatus: "PAID",
  displayFulfillmentStatus: "UNFULFILLED",
  risk: { recommendation: "ACCEPT" },
  fulfillmentOrders: { nodes: [group] },
};
const job = {
  orderId: "o",
  id: "fo",
  updatedAt: "today",
  dispatched: true,
  company: "Example",
  number: "123",
  lines: [{ id: "line", quantity: 2 }],
};
function fixture() {
  const v = structuredClone(item),
    writes = [],
    journal = [];
  const api = {
    domain,
    shop: async () => ({ id: "store" }),
    catalog: async () => [structuredClone(v)],
    variant: async () => structuredClone(v),
    setPrice: async (p, id, n) => {
      writes.push(n);
      v.price = (n / 100).toFixed(2);
    },
    orders: async () => [order],
    shipments: async () => order,
    ship: async () => {
      writes.push("shipment");
      return "f";
    },
  };
  const state = {};
  const cycle = (options = {}) =>
    run({ api, config, state, save: async (s) => journal.push(structuredClone(s)), ...options });
  return { v, writes, journal, state, api, cycle };
}
test("Shopify client renews credentials, walks pages and sends typed mutation variables", async () => {
  const calls = [];
  const api = admin(
    { SHOPIFY_SHOP: domain, SHOPIFY_CLIENT_ID: "client", SHOPIFY_CLIENT_SECRET: "example" },
    async (url, options) => {
      assert.equal(options.redirect, "error");
      calls.push(url);
      if (url.endsWith("/access_token")) {
        assert.equal(options.body.get("grant_type"), "client_credentials");
        return Response.json({ access_token: "test", expires_in: 86399 });
      }
      assert.equal(url, "https://" + domain + "/admin/api/2026-04/graphql.json");
      assert.equal(options.headers["X-Shopify-Access-Token"], "test");
      const { query, variables } = JSON.parse(options.body);
      if (query.includes("Identity"))
        return Response.json({ data: { shop: { id: "1", currencyCode: "USD", myshopifyDomain: domain } } });
      if (query.includes("mutation Price")) {
        assert.deepEqual(variables, { productId: "p", variants: [{ id: "v", price: "80.00" }] });
        return Response.json({
          data: { productVariantsBulkUpdate: { productVariants: variables.variants, userErrors: [] } },
        });
      }
      if (query.includes("mutation Ship")) {
        assert.equal(variables.fulfillment.notifyCustomer, false);
        assert.deepEqual(
          variables.fulfillment.lineItemsByFulfillmentOrder[0].fulfillmentOrderLineItems,
          job.lines,
        );
        return Response.json({
          data: {
            fulfillmentCreate: {
              fulfillment: { id: "f", trackingInfo: [{ number: "123" }], status: "SUCCESS" },
              userErrors: [],
            },
          },
        });
      }
      assert.match(query, /query Catalog/);
      return Response.json({
        data: {
          productVariants: {
            nodes: [{ ...item, id: variables.after || "first" }],
            pageInfo: { hasNextPage: !variables.after, endCursor: "second" },
          },
        },
      });
    },
  );
  assert.deepEqual(
    (await snapshot(api)).rows.map((r) => r.id),
    ["first", "second"],
  );
  await api.setPrice("p", "v", 8000);
  assert.equal(await api.ship(job), "f");
  assert.equal(calls.length, 6);
});
test("Shop identity, scopes, partial responses and mutation errors fail closed", async () => {
  assert.throws(() => admin({ SHOPIFY_SHOP: "example.com" }));
  const mock = (payload) =>
    admin({ SHOPIFY_SHOP: domain, SHOPIFY_ADMIN_TOKEN: "test" }, async () => Response.json(payload));
  await assert.rejects(
    mock({ data: { shop: { myshopifyDomain: domain, currencyCode: "CAD" } } }).shop(),
    /USD/,
  );
  await assert.rejects(
    mock({ data: {}, errors: [{ extensions: { code: "ACCESS_DENIED" } }] }).catalog(),
    /ACCESS_DENIED/,
  );
  await assert.rejects(
    mock({ data: { productVariantsBulkUpdate: { userErrors: [{ message: "blocked" }] } } }).setPrice(
      "p",
      "v",
      200,
    ),
    /blocked/,
  );
});
test("Plan, apply, restart, restore, replenish without compounding", async () => {
  const { cycle, v, writes, state, journal } = fixture();
  assert.equal((await cycle()).actions[0].status, "proposed");
  assert.deepEqual(writes, []);
  await cycle({ apply: true });
  assert.equal(journal[0].pending.baseline, 10000);
  assert.equal(state.prices.v.applied, 8000);
  const restart = JSON.parse(JSON.stringify(state));
  await cycle({ apply: true, state: restart });
  assert.deepEqual(writes, [8000]);
  v.inventoryQuantity = 1;
  const result = await cycle({ apply: true, state: restart });
  assert.equal(result.spend, 15000);
  assert.equal(result.reorder[0].order, 3);
  assert.deepEqual(writes, [8000, 10000]);
  assert.deepEqual(restart.prices, {});
});
test("Manual edits, concurrent updates and ineligible products stay untouched", async () => {
  const { cycle, v, api, writes } = fixture();
  await cycle({ apply: true });
  v.price = "95";
  assert.match((await cycle({ apply: true })).exceptions[0].reason, /Merchant/);
  v.price = "100";
  api.variant = async () => ({ ...v, updatedAt: "later" });
  assert.match((await cycle({ apply: true, state: {} })).exceptions[0].reason, /changed/);
  v.product.tags = [];
  await cycle({ apply: true, state: {} });
  assert.deepEqual(writes, [8000]);
});
test("No blind retry after ambiguous write or verification mismatch", async () => {
  for (const lost of [true, false]) {
    const { cycle, api, state } = fixture();
    api.setPrice = async () => {
      if (lost) throw Error("timeout");
    };
    await assert.rejects(cycle({ apply: true }), /timeout|verification/);
    assert.equal(state.pending.id, "v");
    await assert.rejects(cycle({ apply: true }), /Unresolved/);
  }
});
test("Only confirmed, eligible shipments execute once and consume the cycle limit", async () => {
  const { cycle, state, writes } = fixture();
  for (const patch of [
    { test: true },
    { risk: { recommendation: "NONE" } },
    { displayFinancialStatus: "PENDING" },
    { closed: true },
  ]) {
    assert.throws(() => dispatch({ ...order, ...patch }, job));
  }
  for (const patch of [{ lines: [] }, { updatedAt: "old" }, { dispatched: false }, { company: "" }])
    assert.throws(() => dispatch(order, { ...job, ...patch }));
  const options = { apply: true, jobs: [job, job], config: { ...config, maxWrites: 1 } };
  const report = await cycle(options);
  assert.deepEqual(
    report.actions.map((a) => a.status),
    ["verified", "deferred"],
  );
  assert.equal(state.shipped.fo, "f");
  await cycle(options);
  assert.deepEqual(writes, ["shipment", 8000]);
});
test("Confirmed receiving uses a stable Shopify key and refreshes stock before planning", async () => {
  const { api, cycle, v } = fixture();
  const id = "90c09f38-bbaa-421b-b8a8-27f57400cc66";
  const inventoryItemId = "gid://shopify/InventoryItem/2",
    locationId = "gid://shopify/Location/1";
  const receipt = { id, inventoryItemId, locationId, units: 6, confirmed: true };
  v.inventoryItem.id = inventoryItemId;
  v.inventoryQuantity = 2;
  let received = 0;
  const client = admin({ SHOPIFY_SHOP: domain, SHOPIFY_ADMIN_TOKEN: "test" }, async (url, options) => {
    const { query, variables } = JSON.parse(options.body);
    assert.match(query, /@idempotent/);
    assert.equal(variables.key, id);
    assert.deepEqual(variables.input.changes, [{ inventoryItemId, locationId, delta: 6 }]);
    received++;
    v.inventoryQuantity += 6;
    return Response.json({
      data: {
        inventoryAdjustQuantities: {
          userErrors: [],
          inventoryAdjustmentGroup: {
            changes: [
              { item: { id: inventoryItemId }, location: { id: locationId }, delta: 6, name: "available" },
            ],
          },
        },
      },
    });
  });
  api.receive = client.receive;
  const options = { apply: true, receipts: [receipt], config: { ...config, receiving: true } };
  assert.equal((await cycle(options)).reorder[0].order, 2);
  await cycle(options);
  assert.equal(received, 1);
  assert.equal((await cycle({ ...options, receipts: [{ ...receipt, units: 9 }] })).exceptions.length, 1);
});

import { direct, forecast, merchandising, salesHistory } from "../examples/shopify/director.js";
import { supplier } from "../examples/shopify/supplier.js";
const objective = { leadDays: 7, bufferDays: 3, seasonPercent: 100, goal: "revenue", target: 0 };
const clock = Date.parse("2026-10-01T03:00Z");
test("Paid sales buckets exclude test, cancelled and partial days and weight recent weekdays", () => {
  const sale = {
    processedAt: "2026-09-30T03:00Z",
    displayFinancialStatus: "PAID",
    lineItems: { nodes: [{ currentQuantity: 3, variant: { id: "v" } }], pageInfo: { hasNextPage: false } },
  };
  const orders = [
    sale,
    { ...sale, test: true },
    { ...sale, cancelledAt: "today" },
    { ...sale, processedAt: "2026-10-01T01:00Z" },
  ];
  const history = salesHistory(orders, clock).get("v");
  assert.equal(history[55], 3);
  assert.equal(
    history.reduce((a, b) => a + b),
    3,
  );
  assert.throws(() => salesHistory([{ ...sale, lineItems: { pageInfo: { hasNextPage: true } } }], clock));
  const sequence = [...Array(28).fill(1), ...Array(28).fill(4)];
  assert.equal(forecast(sequence, objective).need, 30);
  assert.equal(forecast(sequence, { ...objective, seasonPercent: 150 }).lead, 32);
  const weekends = Array.from({ length: 56 }, (_, i) => (i % 7 === 0 ? 7 : 0));
  assert.equal(forecast(weekends, { ...objective, leadDays: 1 }).lead, 6);
});
test("Changing objectives reallocates a finite budget and inbound reduces shortages", () => {
  const rows = [
    { id: "a", price: 500, cost: 450, stock: 2 },
    { id: "b", price: 300, cost: 150, stock: 0 },
  ];
  const history = new Map(rows.map((r) => [r.id, Array(56).fill(1)]));
  const result = (goal) => direct(rows, history, { ...objective, goal }, 450, new Map([["a", 5]]));
  assert.equal(result("profit").decisions[1].order, 3);
  assert.equal(result("availability").decisions[1].order, 3);
  // Three $3 sales now beat one $5 sale.
  assert.equal(result("revenue").decisions[0].order, 0);
  assert.equal(result("revenue").totals.addedRevenue, 900);
  assert.equal(result("revenue").decisions[0].shortage, 3);
  assert.equal(result("revenue").totals.grossProfit, 100);
});
test("Sequential Shopify moves respect stock, check identity and verify completion", async () => {
  const { cycle, api } = fixture();
  const ids = ["sold", "p", "other"];
  const { ranked, moves } = merchandising(ids, [
    { productId: "sold", stock: 0, score: 10 },
    { productId: "p", stock: 10, score: 2 },
  ]);
  assert.deepEqual(ranked, ["p", "sold", "other"]);
  assert.deepEqual(moves, [{ id: "p", newPosition: "0" }]);
  let current = ids;
  api.sales = async () => new Map();
  api.collection = async () => current;
  api.arrange = async (_, changes) => {
    assert.deepEqual(changes, moves);
    current = ranked;
  };
  const options = {
    config: { ...config, pricing: false, forecast: objective, collection: "gid://shopify/Collection/1" },
    apply: true,
  };
  assert.equal((await cycle(options)).actions[0].status, "verified");
  assert.equal((await cycle(options)).actions.length, 0);
});
test("Supplier purchase is separately enabled, tracked, deduplicated, and capped across runs", async () => {
  const { api, v, cycle, state } = fixture();
  v.product.tags = ["sc:buy"];
  v.inventoryItem.id = "ii";
  v.inventoryQuantity = 0;
  api.sales = async () => new Map([["v", Array(56).fill(1)]]);
  let sent = 0,
    body;
  const placed = new Map();
  const gateway = supplier(
    { SUPPLIER_URL: "https://supplier.example/api", SUPPLIER_TOKEN: "demo" },
    async (url, options) => {
      if (options.method === "POST") {
        body = JSON.parse(options.body);
        assert.equal(url, "https://supplier.example/api/orders");
        assert.equal(options.headers["Idempotency-Key"], body.id);
        sent++;
        placed.set(body.id, body);
        return Response.json({ ...body, status: "accepted" });
      }
      const prior = placed.get(url.split("/").pop());
      assert.ok(prior);
      return Response.json({ ...prior, status: "shipped", tracking: "tracking-1" });
    },
  );
  const options = {
    config: { ...config, forecast: objective, purchasing: { monthlyCents: 20000 } },
    now: clock,
    apply: true,
    supplier: gateway,
  };
  assert.equal((await cycle(options)).actions[0].status, "proposed");
  assert.equal(sent, 0);
  options.purchase = true;
  await cycle(options);
  assert.equal(body.totalCents, 15000);
  const second = await cycle({ ...options, purchase: false });
  assert.equal(second.forecast.decisions[0].inbound, 3);
  assert.equal(second.reorder[0].order, 1);
  assert.equal(second.purchases[0].tracking, "tracking-1");
  await cycle(options);
  assert.equal(body.totalCents, 5000);
  assert.equal((await cycle({ ...options, purchase: false })).spend, 0);
  assert.equal(sent, 2);
  assert.equal(Object.keys(state.purchases).length, 2);
});
test("Untagged variants do not consume supplier funds and an ambiguous response pauses purchases", async () => {
  const { api, v, cycle, state } = fixture();
  v.product.tags = ["sc:buy"];
  v.inventoryItem.id = "ii";
  v.inventoryQuantity = 0;
  api.catalog = async () => [
    { ...item, id: "exclude", sku: "other", inventoryQuantity: 0 },
    structuredClone(v),
  ];
  api.sales = async () =>
    new Map([
      ["exclude", Array(56).fill(15)],
      ["v", Array(56).fill(1)],
    ]);
  const options = {
    config: { ...config, forecast: objective, purchasing: { monthlyCents: 5000 } },
    apply: true,
    purchase: true,
    supplier: { place: async (po) => ({ ...po, totalCents: 10000, status: "accepted" }) },
  };
  await assert.rejects(cycle(options), /acknowledgment/);
  assert.equal(state.pending.type, "purchase");
  assert.equal(state.pending.lines[0].variantId, "v");
  await assert.rejects(cycle(options), /Unresolved/);
});
test("Admin sales, manual collection ordering and asynchronous completion use Shopify contracts", async () => {
  const ops = [];
  const client = admin({ SHOPIFY_SHOP: domain, SHOPIFY_ADMIN_TOKEN: "test" }, async (url, opts) => {
    const { query, variables } = JSON.parse(opts.body);
    const op = query.match(/(?:mutation|query)\s+(\w+)/)[1];
    ops.push(op);
    const connection = { nodes: [], pageInfo: { hasNextPage: false } };
    if (op === "Sales") {
      assert.match(variables.search, /2026-08-06T00:00:00.000Z/);
      return Response.json({ data: { orders: connection } });
    }
    if (op === "Display")
      return Response.json({ data: { collection: { sortOrder: "MANUAL", products: connection } } });
    if (op === "Arrange")
      return Response.json({ data: { collectionReorderProducts: { userErrors: [], job: { id: "job" } } } });
    assert.equal(variables.id, "job");
    return Response.json({ data: { job: { done: true } } });
  });
  assert.equal((await client.sales(clock)).size, 0);
  assert.deepEqual(await client.collection("collection"), []);
  await client.arrange("collection", [{ id: "p", newPosition: "0" }]);
  assert.deepEqual(ops, ["Sales", "Display", "Arrange", "Progress"]);
});

test("A $100 budget buys ten $20 margins instead of one $60 margin", () => {
  const rows = [
    { id: "a", price: 16000, cost: 10000, stock: 0 },
    { id: "b", price: 3000, cost: 1000, stock: 0 },
  ];
  const result = direct(
    rows,
    new Map(rows.map((r) => [r.id, Array(56).fill(1)])),
    { ...objective, goal: "profit" },
    10000,
  );
  assert.equal(result.method, "exact");
  assert.deepEqual(
    result.decisions.map((r) => r.order),
    [0, 10],
  );
  assert.equal(result.totals.addedProfit, 20000);
  assert.equal(result.totals.spend, 10000);
});
import { allocateOrders } from "../examples/shopify/allocate.js";
test("Bounded purchases agree with exhaustive enumeration across 250 mixed catalogs", () => {
  let seed = 173;
  const rand = (n) => (seed = (seed * 16807) % 2147483647) % n;
  for (let i = 0; i < 250; i++) {
    const budget = rand(100);
    const rows = Array.from({ length: 4 }, () => ({
      cost: rand(30),
      price: rand(55),
      stock: 0,
      sellable: rand(6),
      shortage: rand(6),
    }));
    const goal = i % 2 ? "profit" : "revenue";
    const value = (r) => r.price - (goal === "profit" ? r.cost : 0);
    function optimum(j, remaining) {
      if (j === rows.length) return 0;
      const r = rows[j];
      let best = 0;
      for (let n = 0; n <= Math.min(r.shortage, r.sellable) && r.cost * n <= remaining; n++)
        best = Math.max(best, n * value(r) + optimum(j + 1, remaining - r.cost * n));
      return best;
    }
    assert.equal(allocateOrders(rows, goal, budget), "exact");
    assert.ok(rows.every((r) => r.order <= Math.min(r.sellable, r.shortage)));
    assert.ok(rows.reduce((n, r) => n + r.order * r.cost, 0) <= budget);
    assert.equal(
      rows.reduce((n, r) => n + r.order * value(r), 0),
      optimum(0, budget),
    );
  }
});
test("Large cent capacities declare an approximation and keep spending bounded", () => {
  const rows = [900001, 700000].map((cost) => ({ stock: 0, cost, price: 1800000, shortage: 3, sellable: 3 }));
  assert.equal(allocateOrders(rows, "profit", 2300000), "approximate");
  assert.ok(rows.reduce((n, r) => n + r.order * r.cost, 0) <= 2300000);
});

import { review, learn } from "../examples/shopify/review.js";
test("Reviews compare three policies, stress the original purchases and keep identifying data out of tools", () => {
  const rows = [
    {
      id: "merchant-product",
      index: 0,
      name: "Secret item",
      sku: "PRIVATE",
      stock: 0,
      cost: 200,
      price: 500,
    },
  ];
  const history = new Map([[rows[0].id, Array(56).fill(1)]]);
  const r = review(rows, history, { ...objective, goal: "profit", leadDays: 28, bufferDays: 0 }, 10000);
  assert.equal(r.tools.executive.plans.length, 3);
  assert.equal(r.tools.finance.downside.unsold, 7);
  assert.equal(r.tools.finance.downside.profit, 6300);
  assert.equal(r.tools.merchandising.first, 0);
  assert.doesNotMatch(JSON.stringify(r.tools), /merchant-product|Secret|PRIVATE/);
});
test("Projection memory scores the correct 28-day cohort once, even after downtime", () => {
  const memory = {};
  const day = 86400000;
  const rows = [{ id: "a", month: 42 }];
  assert.equal(learn(memory, clock, new Map(), rows), null);
  const original = memory.start;
  assert.equal(learn(memory, clock + 20 * day, new Map(), rows), null);
  const sales = new Map([
    ["a", Array.from({ length: 56 }, (_, i) => (i >= 25 && i < 53 ? 1 : 5))],
    ["b", Array(56).fill(100)],
  ]);
  assert.deepEqual(learn(memory, clock + 31 * day, sales, rows), {
    predicted: 42,
    observed: 28,
    start: original,
  });
});

import { listen, signals } from "../examples/shopify/events.js";
import { createHmac } from "node:crypto";
test("Signed Shopify notifications only wake the operator once per payload", async () => {
  let wakes = 0;
  const secret = "fixture";
  const server = await listen({ domain, secret, port: 0, notify: () => wakes++ });
  try {
    const body = '{"id":42}';
    const signature = createHmac("sha256", secret).update(body).digest("base64");
    const send = (data, shop = domain) =>
      fetch("http://127.0.0.1:" + server.address().port + "/events/shopify", {
        method: "POST",
        headers: {
          "x-shopify-shop-domain": shop,
          "x-shopify-topic": "orders/paid",
          "x-shopify-hmac-sha256": signature,
        },
        body: data,
      });
    assert.equal((await send(body + " ")).status, 401);
    assert.equal((await send(body, "other.myshopify.com")).status, 403);
    assert.equal((await send(body)).status, 200);
    assert.equal((await send(body)).status, 200);
    assert.equal(wakes, 1);
    const events = signals();
    events.notify();
    events.notify();
    await events.wait(1000, 1);
    const waiting = events.wait(1000, 1);
    setTimeout(events.notify, 5);
    await waiting;
  } finally {
    server.close();
  }
});

import { choosePlan, tuneHistory } from "../examples/shopify/today.js";
test("Today adapts a sustained trend without replacing observed outcomes or sparse history", () => {
  const growing = Array.from({ length: 56 }, (_, i) => Math.floor(i / 7) + 1);
  const sparse = growing.map((n) => Number(n === 8));
  const history = new Map([
    ["v", growing],
    ["s", sparse],
  ]);
  const { tuned, changes } = tuneHistory([{ id: "v" }, { id: "s" }], history);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].wins, 4);
  assert.equal(tuned.get("v")[0], 7);
  assert.equal(history.get("v")[0], 1);
  assert.deepEqual(tuned.get("s"), sparse);
  const plans = [
    { goal: "profit", profit: 1000, downside: { profit: 20 } },
    { goal: "availability", profit: 900, downside: { profit: 500 } },
  ];
  assert.equal(choosePlan("owner", plans), "profit");
  assert.equal(choosePlan("downside", plans), "availability");
});
test("Today refuses policy conflicts before any operator activity", async () => {
  const { cycle, api } = fixture();
  let reads = 0;
  api.shop = async () => {
    reads++;
    return { id: "store" };
  };
  for (const today of [
    "profit $161",
    "check stock target 1",
    "30% off surplus",
    "10% off",
    "sale margin 20%",
    "profit then revenue",
    "publish storefront",
    "profit then check stock budget 80 then today $90",
  ]) {
    await assert.rejects(cycle({ config: { ...config, forecast: objective, today }, apply: true }));
  }
  assert.equal(reads, 0);
});
test("Today applies one cycle across warehouse, pricing, collection and supplier then reconciles inbound stock", async () => {
  const { api, cycle, v, writes, state } = fixture();
  const low = structuredClone(item);
  low.id = "empty";
  low.sku = "empty";
  low.inventoryQuantity = 0;
  low.product.id = "sold";
  low.product.tags = ["sc:buy"];
  low.inventoryItem.id = "ii2";
  v.inventoryItem.id = "ii1";
  api.catalog = async () => structuredClone([v, low]);
  api.variant = async (id) => structuredClone(id === v.id ? v : low);
  api.sales = async () =>
    new Map([
      ["v", Array(56).fill(1)],
      ["empty", Array(56).fill(2)],
    ]);
  api.receive = async (receipt) => {
    v.inventoryQuantity += receipt.units;
    writes.push("received");
  };
  let collection = ["sold", "p"],
    placed;
  api.collection = async () => collection.slice();
  api.arrange = async (_, moves) => {
    assert.deepEqual(moves, [{ id: "p", newPosition: "0" }]);
    collection.reverse();
  };
  const gateway = {
    place: async (po) => {
      placed = po;
      return { ...po, status: "accepted" };
    },
    track: async () => ({ ...placed, status: "shipped" }),
  };
  const rules = {
    ...config,
    forecast: objective,
    receiving: true,
    collection: "gid://shopify/Collection/1",
    purchasing: { monthlyCents: 10000 },
    today:
      "Maximize profit with $100 then check stock then 10% off surplus only then find a product to feature then preview storefront",
  };
  const options = {
    config: rules,
    jobs: [job],
    receipts: [
      {
        id: "00000000-0000-0000-0000-000000000001",
        inventoryItemId: "ii1",
        locationId: "gid://shopify/Location/1",
        confirmed: true,
        units: 3,
      },
    ],
    supplier: gateway,
    now: clock,
  };
  const dry = await cycle(options);
  assert.equal(dry.actions.length, 5);
  assert.ok(dry.actions.every((a) => a.status === "proposed"));
  assert.deepEqual(writes, []);
  const live = await cycle({ ...options, apply: true, purchase: true });
  assert.deepEqual(
    live.actions.map((a) => a.type),
    ["fulfill", "receive", "price", "merchandise", "purchase"],
  );
  assert.ok(live.actions.every((a) => a.status === "verified"));
  assert.deepEqual(writes, ["shipment", "received", 9000]);
  assert.equal(live.today.selected, "profit");
  assert.equal(live.today.feature, "v");
  assert.equal(placed.totalCents, 10000);
  assert.equal(placed.lines[0].units, 2);
  const again = await cycle({ ...options, apply: true, purchase: true });
  assert.equal(again.actions.length, 0);
  assert.equal(again.today.budgetCents, 0);
  assert.equal(again.forecast.decisions[1].inbound, 2);
  assert.equal(state.purchases[placed.id].status, "shipped");
  assert.equal(config.discount, 20);
});

import { stageToday } from "../examples/shopify/handoff.js";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
test("Operator CLI reads a pinned Today workflow and journals the verified Shopify mutation", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "today-cli-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const shop = "fixture.myshopify.com";
  const root = join(cwd, ".shopify-state", shop);
  const rules = { ...config, shop, orders: false, fulfillment: false, forecast: objective };
  await writeFile(join(cwd, "policy.json"), JSON.stringify(rules));
  const { id } = await stageToday(root, shop, "10% off surplus only then biggest savings first");
  const cli = fileURLToPath(new URL("../examples/shopify/cli.js", import.meta.url));
  const runCLI = (...flags) =>
    promisify(execFile)(
      process.execPath,
      [
        "--import",
        new URL("./shopify-transport.mjs", import.meta.url).href,
        cli,
        "policy.json",
        "--today=" + id,
        ...flags,
      ],
      { cwd, env: { SHOPIFY_SHOP: shop, SHOPIFY_ADMIN_TOKEN: "test" } },
    );
  const dry = JSON.parse((await runCLI()).stdout);
  assert.equal(dry.actions[0].status, "proposed");
  assert.equal(dry.today.id, id);
  await runCLI("--apply");
  const report = JSON.parse(await readFile(join(root, "report.json"), "utf8"));
  assert.equal(report.today.id, id);
  assert.equal(report.actions[0].status, "verified");
  assert.equal(JSON.parse(await readFile(join(root, "events.jsonl"), "utf8")).to, 9000);
  await writeFile(join(root, "today", id + ".json"), JSON.stringify({ brief: "today" }));
  await assert.rejects(runCLI("--apply"), /workflow changed/);
});
test("Today surplus sale scales markdown depth and restores against the saved baseline", async () => {
  const { v, cycle, api, writes } = fixture();
  api.sales = async () => new Map([["v", Array(56).fill(1)]]);
  const options = { config: { ...config, today: "surplus sale", forecast: objective }, apply: true };
  v.inventoryQuantity = 24;
  const first = await cycle(options);
  assert.equal(first.actions[0].discount, 10);
  await cycle(options);
  v.inventoryQuantity = 50;
  await cycle(options);
  v.inventoryQuantity = 9;
  await cycle(options);
  assert.deepEqual(writes, [9000, 8000, 10000]);
});
