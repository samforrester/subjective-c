# Forecasting, merchandising and purchasing

## Today

![The Owner dashboard shows weekly units, stock risks, the buying plan and shelf candidates](assets/today.png)

Open [Today](http://127.0.0.1:4321/store#today) or press Ctrl/⌘ + K in Store outside a workflow. The four perspectives use the same scenario. Owner compares projected gross profit across three allocations, breaking ties by lower spend. Buyer prioritizes stock risks. Finance surfaces the cost and downside of the selected plan. Growth ranks products with spare stock by daily gross profit. Select a row to search for that variant.

For live operation, [stage a finished workflow or configure a headless Today policy](SHOPIFY.md#run-today-with-the-operator).

The local planner recognizes specific goals and numbers. Use one goal per step and join up to five steps with **then**. Try these examples.

- `Protect availability with a 21-day lead time and $2,000 then stress test`
- `20% off surplus only with a 35% margin then biggest savings first`
- `Check stock with target 18 and a $900 budget then preview storefront`

![A $1,500 buying workflow split into profit, stock and storefront steps](assets/workflow.png)

Review the interpreted steps before starting. Unrecognized wording can be ignored. Forecast uses demand, while Check stock opens the fixed-target Replenish view. Settings carry forward until changed. Previous restores the state before the current step. Undo restores the starting scenario, filters and bag. Finish keeps the simulation. Loading a new catalog resets the scenario and ends a running workflow. The planner uses no hosted model and makes no Shopify writes.

### Import daily units

1. Use **Import Shopify CSV** with [sample products](../examples/shopify/sample/products.csv) or your own catalog with unique Variant SKU values.
2. In Today, select **Load daily CSV** and choose [sample daily sales](../examples/shopify/sample/daily.csv) or a matching file with the columns below.
3. Check the window and variant count. **Use history** replaces the current sales data in this tab. Open Forecast to inspect individual weeks.

```csv
Date,SKU,Units
2025-03-01,TOTE,2
2025-03-02,TOTE,4
```

Use complete UTC dates and nonnegative whole units. Repeated rows add together. SKUs match exactly after trimming. Unknown or ambiguous SKUs reject the file. The last reported date ends the 56-day window. Earlier rows are ignored and missing days or variants count as zero. Include a zero row on the final day if necessary. Partial exports can understate demand. The import limit is 16 MB and 999,999 units per SKU per day.

## Work with a product export

- **Pricing** exports the original product columns and rows with adjusted variant prices. Use a trusted source file. Original cells, including spreadsheet formulas, carry through. Check compare-at pricing and any market-specific price fields separately. Search filters the display only.
- **Replenish** exports a proposed order. Set a target above zero. A budget limits spending to known costs, allocating one unit per eligible variant each round, lowest stock first. Blank stock is excluded. The quantity column represents one inventory pool.
- **Storefront** previews prices and a local bag. Demo images are bundled. Imported products use initials. No checkout, inventory writes or Shopify credentials are involved.

Use a comma-separated Shopify export with Handle, Title and Variant Price. Include Cost per item and Variant Inventory Qty for margin and stock planning. The simulator assumes USD, supports up to 10,000 priced variants and 16 MB, and runs locally. Reloading clears the catalog and scenario. Run `npm run build:canvas` to use `dist/canvas/Store.html` offline.

## Try a buying decision

Run `npm run playground` and open [Store](http://127.0.0.1:4321/store). Select **Forecast**, set a $2,000 budget and switch between **Prevent stockouts** and **Gross profit**. The eight bars per variant represent the last eight weeks, oldest first. Hover for exact counts. Increase lead time to see how waiting longer for delivery changes the quantity to buy. **Download reorder CSV** exports the full allocation.

![Comparing stock cover, gross profit and revenue under a $1,500 budget](assets/forecast.png)

The screenshot uses the **Buying plan** example in Today. A $1,500 budget buys 16 units for $1,462 under the gross profit objective. The model projects $1,534 in additional gross profit, falling to $945 under the 25% demand shock.

The demo uses synthetic history. For a connected shop, check **Include 8 weeks of sales** before **Sync Shopify**. A product CSV alone contains no sales history. The interactive forecast ignores inbound inventory and uses the prices at sync time. Scenario changes never send an order.

## Run the operator

Follow [Shopify setup](SHOPIFY.md), including `read_orders` access, and use [forecast-policy.json](../examples/shopify/forecast-policy.json) as your local policy. Set the shop domain and run `npm run shopify -- shopify.local.json`. The default forecast policy makes no remote writes. Read the decisions, scores and totals under `forecast` in the operator report. The existing fixed-target policy still works.

- Daily sales use the current quantities on paid and partially refunded orders processed over 56 complete UTC days. Test and cancelled orders are excluded. Deleted variants are skipped. The reader stops on more than 10,000 orders or an eligible order with over 100 lines. Large reads can take several minutes.
- Each weekday uses eight observations. The most recent four carry double weight. The forecast blends 75% weekday rate and 25% overall daily rate. Set `seasonPercent` from 10 to 300 to model seasonal shifts. A value of 100 leaves the forecast unchanged. No annual seasonality is inferred.
- The target is the greater of the policy minimum and projected sales over `leadDays` plus `bufferDays`. Subtract tracked stock and outstanding units from recorded purchase orders. The operator also uses this target to protect stock from markdowns. New or sold-out products can have artificially low observed demand, so set the minimum deliberately.
- Availability buys the lowest cover first. Profit and revenue optimize whole units within the available cents. The target, known unit cost, tracked stock, buying eligibility and estimated sales in the four weeks after delivery constrain each order. A financial plan can leave budget unused. These plans assume the supplier delivers on time, inbound units arrive at the end of lead time and existing demand continues. Stockouts during lead time do not carry forward.
- The optimizer groups quantities into binary batches and scales the cash limit by the common divisor of eligible costs. The exact solver finds the best projected return with the lowest spend on ties. Above 500,000 scaled budget steps or eight million batch and budget combinations it compares a return-per-dollar allocation with a single-product allocation. The interface and report label this fallback as approximate. For example, a $100 budget can fund one unit with a $60 margin or ten units with $20 margins. Given demand for both, the profit plan buys ten.
- Top-line revenue and gross profit use on-hand inventory for the next 28 days. The comparison cards show incremental revenue and gross profit on the proposed order for the four weeks after delivery. Revenue omits shipping, taxes and overhead. Gross profit excludes units without known costs. The finance view holds purchases fixed while reducing projected lead-time and post-delivery demand by 25%.
- Add a top-level `"collection": "gid://shopify/Collection/123"` to manage one manually sorted Shopify collection with up to 250 products. Grant `write_products`. The highest in-stock variant score represents each product. Out-of-stock products trail available ones. Equal scores preserve the current order. Review `original` and `ranked` in a dry run. With `--apply`, the operator [submits sequential moves](https://shopify.dev/docs/api/admin-graphql/2026-04/mutations/collectionReorderProducts), polls the job and verifies the resulting order. Removing the field stops future reorders. Use the recorded original order to restore manually.

## Review five perspectives

Open [Forecast](http://127.0.0.1:4321/store#forecast) or run `npm run build:canvas` and open `dist/canvas/Forecast.html`. Select one of the three plans to change the buy list and reorder CSV. Compare cash use, stress-test demand, locate the first stockout, choose a profitable product to feature, or preview the shopper experience. These work offline.

Applied forecast cycles save a 28-day demand prediction and the active variant IDs. A subsequent run 28 to 56 days later compares that projection with paid units for the same cohort over the same dates. An older window is skipped when the history no longer covers it. See `forecast.tools.executive.previous` in the report. Observed sales are constrained by stock availability. This comparison does not retrain a model.

### Optional AI brief

The local calculations always run without a model. For a single model-assisted dry run, use Node 22+, install the separate AI SDK dependencies with `npm ci --prefix examples/ai-sdk`, set `SUBJECTIVE_MODEL` and `AI_GATEWAY_API_KEY` in the server environment, and run the following command with your connected forecast policy.

```sh
npm run shopify -- shopify.local.json --brief
```

One model consults five read-only tools for the executive, finance, merchandising, growth and storefront perspectives. It receives scenario totals, counts, row positions, the budget and any previous aggregate prediction result. This sends commercial metrics to the configured AI provider. Product details, shop identity, customer records and credentials are excluded from tool results. The structured `brief` field in the report contains a recommended goal or hold, rationale, risk and proposed experiment. This flag cannot be combined with live writes, purchasing or watch mode. Run the model tests with `npm test --prefix examples/ai-sdk`.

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

### Optional shelf experiment

Set **Test the default order** to compare Featured with lowest price or biggest savings. The setting defaults to Off. Outside the theme editor, eligible shoppers are assigned 50/50 per browser session for that section and test. Saved choices take precedence. The test requires Shopify's customer privacy API to report analytics permission. Without permission the normal shelf stays in place.

Subscribe to the custom Shopify customer event `subjective_shelf` in an analytics pixel. The payload contains section, test, assigned group, current sort and event type. A rendered shelf publishes one view on intersection and at most one product click. Compare clicks divided by views by assigned group for a predefined period. This measures shelf engagement only. No pixel, winning treatment or theme is automatically published.
