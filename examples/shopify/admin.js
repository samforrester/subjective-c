import { salesHistory, windowEnd } from "./director.js";
// Server only. Never expose a general GraphQL proxy to Store.
const version = "2026-04";
export const variantFields = `id title sku price inventoryQuantity updatedAt
  inventoryItem { id tracked unitCost { amount currencyCode } }
  product { id handle title status tags }`;
const orderFields = `id name updatedAt cancelledAt closed test displayFinancialStatus
  displayFulfillmentStatus risk { recommendation }`;
const shipmentFields = `id status updatedAt supportedActions { action }
  lineItems(first: 100) { pageInfo { hasNextPage } nodes { id sku remainingQuantity } }`;

export function admin(env, transport = fetch) {
  const domain = env.SHOPIFY_SHOP;
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain || ""))
    throw Error("Set SHOPIFY_SHOP to the permanent store.myshopify.com domain.");
  const origin = "https://" + domain;
  let token = env.SHOPIFY_ADMIN_TOKEN;
  let expires = token ? Infinity : 0;
  if (!token && !(env.SHOPIFY_CLIENT_ID && env.SHOPIFY_CLIENT_SECRET))
    throw Error("Configure a Shopify Admin token or app client credentials on the server.");
  async function post(path, headers, body) {
    const response = await transport(origin + path, {
      method: "POST",
      headers,
      body,
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok)
      throw Error("Shopify HTTP " + response.status + ". Check the app installation and access scopes.");
    if (
      response.headers.get("x-shopify-api-version") &&
      response.headers.get("x-shopify-api-version") !== version
    )
      throw Error("Shopify API version changed. Verify the integration before resuming.");
    return response.json();
  }
  async function graphql(query, variables = {}) {
    if (Date.now() >= expires) {
      const result = await post(
        "/admin/oauth/access_token",
        { "Content-Type": "application/x-www-form-urlencoded" },
        new URLSearchParams({
          grant_type: "client_credentials",
          client_id: env.SHOPIFY_CLIENT_ID,
          client_secret: env.SHOPIFY_CLIENT_SECRET,
        }),
      );
      if (!result.access_token || !(result.expires_in > 60)) throw Error("Shopify authorization failed.");
      token = result.access_token;
      expires = Date.now() + (result.expires_in - 60) * 1000;
    }
    const result = await post(
      "/admin/api/" + version + "/graphql.json",
      { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
      JSON.stringify({ query, variables }),
    );
    if (result.errors?.length || !result.data)
      throw Error(
        "Shopify GraphQL error: " + (result.errors?.[0]?.extensions?.code || "check scopes and API version"),
      );
    const throttle = result.extensions?.cost?.throttleStatus;
    if (throttle?.restoreRate > 0 && throttle.currentlyAvailable < 450)
      await new Promise((resolve) =>
        setTimeout(resolve, Math.ceil(((450 - throttle.currentlyAvailable) * 1000) / throttle.restoreRate)),
      );
    return result.data;
  }
  async function pages(key, query, variables = {}) {
    const list = [],
      seen = new Set();
    let after = null;
    for (;;) {
      const { nodes, pageInfo } = (await graphql(query, { after, ...variables }))[key];
      for (const node of nodes) {
        if (!node.id || seen.has(node.id) || list.length >= 10000)
          throw Error("Catalog or queue inconsistent or over 10,000 entries. Refresh before continuing.");
        seen.add(node.id);
        list.push(node);
      }
      if (!pageInfo.hasNextPage) return list;
      if (!nodes.length || !pageInfo.endCursor || pageInfo.endCursor === after)
        throw Error("Incomplete Shopify pagination.");
      after = pageInfo.endCursor;
    }
  }
  function checked(payload) {
    if (!payload || payload.userErrors?.length)
      throw Error("Shopify rejected the change: " + (payload?.userErrors?.[0]?.message || "no payload"));
    return payload;
  }
  return {
    domain,
    async shop() {
      const { shop } = await graphql("query Identity {shop {id myshopifyDomain currencyCode}}");
      if (shop.myshopifyDomain !== domain || shop.currencyCode !== "USD")
        throw Error("Expected a matching USD Shopify store.");
      return shop;
    },
    catalog: () =>
      pages(
        "productVariants",
        `query Catalog($after:String){productVariants(first:75,after:$after){
      nodes{${variantFields}} pageInfo{hasNextPage endCursor}}}`,
      ),
    async sales(now) {
      const end = windowEnd(now);
      const search =
        "processed_at:>='" +
        new Date(end - 56 * 86400000).toISOString() +
        "' processed_at:<'" +
        new Date(end).toISOString() +
        "'";
      const orders = await pages(
        "orders",
        `query Sales($after:String,$search:String!){
        orders(first:4,after:$after,query:$search,sortKey:PROCESSED_AT){
          nodes{id processedAt test cancelledAt displayFinancialStatus
            lineItems(first:100){nodes{currentQuantity variant{id}} pageInfo{hasNextPage}}}
          pageInfo{hasNextPage endCursor}}}`,
        { search },
      );
      return salesHistory(orders, now);
    },
    async collection(id) {
      const { collection } = await graphql(
        `
          query Display($id: ID!) {
            collection(id: $id) {
              sortOrder
              products(first: 250, sortKey: COLLECTION_DEFAULT) {
                pageInfo {
                  hasNextPage
                }
                nodes {
                  id
                }
              }
            }
          }
        `,
        { id },
      );
      if (collection?.sortOrder !== "MANUAL" || collection.products.pageInfo.hasNextPage)
        throw Error("Use a manually sorted collection of at most 250 products.");
      return collection.products.nodes.map((p) => p.id);
    },
    async arrange(id, moves) {
      const result = await graphql(
        `
          mutation Arrange($id: ID!, $moves: [MoveInput!]!) {
            collectionReorderProducts(id: $id, moves: $moves) {
              job {
                id
              }
              userErrors {
                field
                message
              }
            }
          }
        `,
        { id, moves },
      );
      const job = checked(result.collectionReorderProducts).job;
      if (!job?.id) throw Error("Missing Shopify reorder job.");
      for (let i = 0; i < 20; i++) {
        const response = await graphql("query Progress($id:ID!){job(id:$id){done}}", { id: job.id });
        if (response.job?.done) return;
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      throw Error("Reorder job pending. Verify collection in Shopify.");
    },
    async variant(id) {
      return (await graphql(`query Variant($id:ID!){productVariant(id:$id){${variantFields}}}`, { id }))
        .productVariant;
    },
    async setPrice(productId, id, cents) {
      const result = await graphql(
        `
          mutation Price($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
            productVariantsBulkUpdate(
              productId: $productId
              variants: $variants
              allowPartialUpdates: false
            ) {
              productVariants {
                id
                price
              }
              userErrors {
                field
                message
              }
            }
          }
        `,
        { productId, variants: [{ id, price: (cents / 100).toFixed(2) }] },
      );
      const [updated] = checked(result.productVariantsBulkUpdate).productVariants;
      if (updated?.id !== id || money(updated.price) !== cents)
        throw Error("Shopify did not confirm the price.");
    },
    async receive({ id, inventoryItemId, locationId, units }) {
      const result = await graphql(
        `
          mutation Receive($input: InventoryAdjustQuantitiesInput!, $key: String!) {
            inventoryAdjustQuantities(input: $input) @idempotent(key: $key) {
              userErrors {
                field
                message
              }
              inventoryAdjustmentGroup {
                changes {
                  name
                  delta
                  item {
                    id
                  }
                  location {
                    id
                  }
                }
              }
            }
          }
        `,
        {
          key: id,
          input: {
            reason: "received",
            name: "available",
            referenceDocumentUri: "subjective-c://receipts/" + id,
            changes: [{ inventoryItemId, locationId, delta: units }],
          },
        },
      );
      const group = checked(result.inventoryAdjustQuantities).inventoryAdjustmentGroup;
      if (
        !group?.changes.some(
          (c) =>
            c.item?.id === inventoryItemId &&
            c.location?.id === locationId &&
            c.name === "available" &&
            c.delta === units,
        )
      )
        throw Error("Shopify did not confirm the receipt.");
    },
    orders: () =>
      pages(
        "orders",
        `query Queue($after:String){orders(first:50,after:$after,query:"status:open"){
      nodes{${orderFields}} pageInfo{hasNextPage endCursor}}}`,
      ),
    async shipments(id) {
      return (
        await graphql(
          `query Dispatch($id:ID!){order(id:$id){${orderFields}
        fulfillmentOrders(first:5){pageInfo{hasNextPage} nodes{${shipmentFields}}}}}`,
          { id },
        )
      ).order;
    },
    async ship(job) {
      const result = await graphql(
        `
          mutation Ship($fulfillment: FulfillmentInput!) {
            fulfillmentCreate(fulfillment: $fulfillment) {
              fulfillment {
                id
                status
                trackingInfo {
                  number
                }
              }
              userErrors {
                field
                message
              }
            }
          }
        `,
        {
          fulfillment: {
            notifyCustomer: false,
            trackingInfo: { number: job.number, company: job.company },
            lineItemsByFulfillmentOrder: [
              {
                fulfillmentOrderId: job.id,
                fulfillmentOrderLineItems: job.lines.map(({ id, quantity }) => ({ id, quantity })),
              },
            ],
          },
        },
      );
      const shipment = checked(result.fulfillmentCreate).fulfillment;
      if (
        !shipment?.id ||
        shipment.status !== "SUCCESS" ||
        !shipment.trackingInfo.some((t) => t.number === job.number)
      )
        throw Error("Unconfirmed fulfillment. Reconcile with Shopify.");
      return shipment.id;
    },
  };
}
export function money(amount) {
  if (!/^\d{1,9}(\.\d{1,2}0*)?$/.test(String(amount))) throw Error("Expected USD prices in whole cents.");
  return Math.round(Number(amount) * 100);
}
export function record(v, index) {
  const unit = v.inventoryItem.unitCost;
  if (unit && unit.currencyCode !== "USD") throw Error("Expected USD unit cost.");
  return {
    index,
    id: v.id,
    productId: v.product.id,
    handle: v.product.handle,
    name: v.product.title,
    options: v.title === "Default Title" ? "" : v.title,
    sku: v.sku || "",
    price: money(v.price),
    cost: unit ? money(unit.amount) : null,
    stock: v.inventoryItem.tracked ? v.inventoryQuantity : null,
  };
}

export async function snapshot(api) {
  await api.shop();
  const rows = (await api.catalog()).filter((v) => v.product.status === "ACTIVE").map(record);
  return { domain: api.domain, rows, at: new Date().toISOString() };
}
