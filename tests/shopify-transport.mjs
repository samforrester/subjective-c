// Preloaded only in the isolated CLI integration test.
import assert from "node:assert/strict";
const productVariant = {
  id: "v",
  title: "Default Title",
  price: "100.00",
  sku: "ABC",
  inventoryQuantity: 30,
  product: { id: "p", status: "ACTIVE", title: "Coat", handle: "coat", tags: ["sc:manage"] },
  inventoryItem: { tracked: true, id: "ii", unitCost: { amount: "40.00", currencyCode: "USD" } },
};
const shop = { id: "shop", myshopifyDomain: "fixture.myshopify.com", currencyCode: "USD" };
const pageInfo = { hasNextPage: false };
globalThis.fetch = async (url, options) => {
  assert.equal(url, "https://fixture.myshopify.com/admin/api/2026-04/graphql.json");
  const { query, variables } = JSON.parse(options.body);
  const respond = (data) => Response.json({ data });
  if (query.includes("query Identity")) return respond({ shop });
  if (query.includes("query Catalog"))
    return respond({ productVariants: { nodes: [productVariant], pageInfo } });
  if (query.includes("query Sales")) return respond({ orders: { nodes: [], pageInfo } });
  if (query.includes("query Variant")) return respond({ productVariant });
  if (query.includes("mutation Price")) {
    assert.equal(productVariant.price, "100.00");
    assert.deepEqual(variables, { productId: "p", variants: [{ id: "v", price: "90.00" }] });
    productVariant.price = "90.00";
    return respond({ productVariantsBulkUpdate: { productVariants: [productVariant], userErrors: [] } });
  }
  throw Error("Unexpected Shopify operation");
};
