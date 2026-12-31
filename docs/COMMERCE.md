# Forecasting, merchandising and purchasing

## Try a buying decision

Run `npm run playground` and open [Store](http://127.0.0.1:4321/store). Select **Forecast**, set a $2,000 budget and switch between **Prevent stockouts** and **Gross profit**. The eight bars per variant represent the last eight weeks, oldest first. Hover for exact counts. Increase lead time to see how waiting longer for delivery changes the quantity to buy. **Download reorder CSV** exports the full allocation.

The demo uses synthetic history. For a connected shop, check **Include 8 weeks of sales** before **Sync Shopify**. A product CSV alone contains no sales history. The interactive forecast ignores inbound inventory and uses the prices at sync time. Scenario changes never send an order.

## Run the operator

Follow [Shopify setup](SHOPIFY.md), including `read_orders` access, and use [forecast-policy.json](../examples/shopify/forecast-policy.json) as your local policy. Set the shop domain and run `npm run shopify -- shopify.local.json`. The default forecast policy makes no remote writes. Read the decisions, scores and totals under `forecast` in the operator report. The existing fixed-target policy still works.

- Daily sales use the current quantities on paid and partially refunded orders processed over 56 complete UTC days. Test and cancelled orders are excluded. Deleted variants are skipped. The reader stops on more than 10,000 orders or an eligible order with over 100 lines. Large reads can take several minutes.
- Each weekday uses eight observations. The most recent four carry double weight. The forecast blends 75% weekday rate and 25% overall daily rate. Set `seasonPercent` from 10 to 300 to model seasonal shifts. A value of 100 leaves the forecast unchanged. No annual seasonality is inferred.
- The target is the greater of the policy minimum and projected sales over `leadDays` plus `bufferDays`. Subtract tracked stock and outstanding units from recorded purchase orders. The operator also uses this target to protect stock from markdowns. New or sold-out products can have artificially low observed demand, so set the minimum deliberately.
- The operator funds higher scores first. `availability` prioritizes least cover. `revenue` uses daily sales times price. `profit` uses daily sales times unit gross profit and skips nonpositive margins. These are ranking heuristics. The 28-day revenue and gross profit estimates use on-hand stock at current prices, exclude future arrivals, and omit shipping, tax, marketing and overhead. Units with unknown cost are excluded from profit.
- Add a top-level `"collection": "gid://shopify/Collection/123"` to manage one manually sorted Shopify collection with up to 250 products. Grant `write_products`. The highest in-stock variant score represents each product. Out-of-stock products trail available ones. Equal scores preserve the current order. Review `original` and `ranked` in a dry run. With `--apply`, the operator [submits sequential moves](https://shopify.dev/docs/api/admin-graphql/2026-04/mutations/collectionReorderProducts), polls the job and verifies the resulting order. Removing the field stops future reorders. Use the recorded original order to restore manually.

## Connect a supplier

The adapter calls one merchant-configured HTTPS gateway. Your gateway must support this contract and map SKUs to the supplier's products and shipping destination. It must honor unit prices, total cost and idempotency keys and reject unavailable or partial orders without charging. Test against a sandbox first.

1. Set `SUPPLIER_URL` to the base URL and `SUPPLIER_TOKEN` to a server-side bearer token. Tag only eligible products `sc:buy`. Each variant needs a unique nonblank SKU, tracked inventory and a positive cost.
2. Add `"purchasing": {"monthlyCents": 500000}` to the local forecast policy for a $5,000 UTC calendar-month cap. This restricts the buying allocation to eligible products. The smaller of the remaining monthly allowance and per-cycle `budgetCents` applies. The cap covers orders recorded by this worker only. Keep one persistent state directory.
3. Run a dry cycle and inspect the proposed lines. Even `--apply` alone leaves purchases proposed. The command **`npm run shopify -- shopify.local.json --apply --purchase` can spend real money**. It recalculates the plan and checks live stock, SKU, tag and unit cost before posting. Add `--watch` only after verifying the first order. Purchases count against the write limit after other mutations.
4. Track deliveries with the same gateway configured. The worker polls accepted and shipped orders using `GET /orders/{id}`. Each response must echo the purchase ID, total and currency with a status of `accepted`, `shipped`, `delivered` or `cancelled`. Optional `tracking` and `eta` strings appear in the report. Applied cycles persist progress. Cancelled orders release the budget. Delivery never books stock automatically.
5. On physical receipt, use the line's **receiptId** as the `id` in [receipts.json](SHOPIFY.md#receive-inventory) with matching inventory item and full units. Unreceived lines, including delivered packages, reduce subsequent orders until booked. Partial receipts require manual reconciliation.

The worker sends `POST /orders` with an `Idempotency-Key` equal to the purchase UUID. Example request body follows.

```json
{
  "id": "a299b740-1de5-40bf-93a3-e4c5a22668bd",
  "shop": "example.myshopify.com",
  "month": "2026-10",
  "currency": "USD",
  "totalCents": 6000,
  "lines": [
    {
      "variantId": "gid://shopify/ProductVariant/123",
      "inventoryItemId": "gid://shopify/InventoryItem/456",
      "sku": "SC-01",
      "units": 3,
      "unitCents": 2000,
      "receiptId": "c62b7fd1-c26d-487c-8806-5f776bfc14fb"
    }
  ]
}
```

Example response for either operation.

```json
{"id":"a299b740-1de5-40bf-93a3-e4c5a22668bd","currency":"USD","totalCents":6000,"status":"accepted"}
```

If the gateway response is ambiguous, the operator leaves the write pending. Stop the worker and look up that exact ID. Do not resubmit with a fresh ID. Reconcile a confirmed order into `state.purchases[id]` using the original lines and verified response, following the [recovery guide](SHOPIFY.md#audit-and-recovery).

## Personalize the storefront

Copy [subjective-shelf.liquid](../examples/shopify/theme/sections/subjective-shelf.liquid) into the `sections` folder of a duplicate Shopify Online Store 2.0 theme. Add **Subjective shelf** in the theme editor, select a collection and preview it before publishing. This section links to the theme's product pages. Shopify handles variant selection and checkout.

Shoppers can bring lower-priced items, larger savings or products similar to their cart to the front of the displayed set. Similarity uses product type and deprioritizes items already in the cart. The section reads the cart when Shopify renders the page. The optional memory stores only the selected sort mode per section in the browser. Without JavaScript the collection remains browsable.
