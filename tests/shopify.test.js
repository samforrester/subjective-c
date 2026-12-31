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
