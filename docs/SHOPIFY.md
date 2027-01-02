# Shopify operator

Connect a single USD store to Subjective C. The local Store page reads the active catalog. A separate Node process reads a merchant policy and warehouse events, computes actions, writes to Shopify when enabled and records confirmations. It runs deterministic rules without sending store data to a language model.

For sales-based buying plans, live collection ordering, optional supplier orders and the Shopify theme section, see [Forecasting, merchandising and purchasing](COMMERCE.md).

## Connect a store

1. Install an app on a development shop first. Set the scopes below in the Shopify Dev Dashboard and install the updated version. The store must allow access to product costs for margin calculations.
2. Set `SHOPIFY_SHOP` to the permanent domain such as `example.myshopify.com`. For an app and store owned by the same Shopify organization, set `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET` using your process secret manager. The operator obtains and renews a [client credentials token](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/client-credentials-grant). Alternatively provide an installed app's valid `SHOPIFY_ADMIN_TOKEN` and manage its rotation externally. This repository does not implement public app installation or OAuth onboarding.
3. Use Node 20.11+ from the repository root. The commands read process environment variables. For a local ignored `.env` file use Node's `--env-file=.env` before the script path. Keep credentials out of the policy and browser.

| Capability | Scopes in addition to catalog reads |
| --- | --- |
| Catalog, stock and cost reads | Start with `read_products` and `read_inventory` |
| Change tagged prices | `write_products` |
| Read the open order queue | `read_orders` and applicable protected customer data approval |
| Post confirmed merchant-managed shipments | `read_merchant_managed_fulfillment_orders`, `write_merchant_managed_fulfillment_orders` and fulfillment permission |
| Post confirmed receipts | `write_inventory` |

Shopify applies its normal order history window. An app with only the standard order scope typically sees the past 60 days. No customer addresses, email addresses or payment details are requested.

```sh
npm ci
cp examples/shopify/policy.json shopify.local.json
# Edit shop in shopify.local.json to match SHOPIFY_SHOP.
npm run shopify -- shopify.local.json
npm run playground
```

Open [Store on loopback](http://127.0.0.1:4321/store) and choose **Sync Shopify**. This loads live data, resets the bag and clears scenario settings. The sliders simulate changes. The operator uses its own policy file. The browser never receives Admin credentials. The preview server and offline HTML files omit sync. Keep the local playground private.

## Run Today with the operator

Use a forecast policy with `read_orders` and a matching shop. Today supplies objectives and numeric settings for the entire operator cycle. All enabled policy capabilities still run, including ones you did not mention in the workflow. The operator rereads Shopify and the warehouse queues every cycle. It never takes quantities, prices, variant IDs or order instructions from the browser.

```mermaid
flowchart LR
  A["Today · Finish"] --> B["Local workflow ID"]
  B --> C["Operator + merchant policy"]
  D["Headless brief"] --> C
  E["Shopify data"] --> C
  C --> F["Dry-run report"]
  C -->|"--apply"| G["Enabled operations"]
  G --> H["Verification + audit log"]
```

### Run without a browser

Copy [today-policy.json](../examples/shopify/today-policy.json) to `shopify.local.json` and set the shop. The example compares three buying plans and monitors orders with writes disabled. Edit the `today` string to change the objective. To use adaptive pricing on tagged products, set `pricing` to true and try `Today then surplus sale then find a product to feature`. Configure a manual collection for live ordering of products.

```sh
npm run shopify -- shopify.local.json
npm run shopify -- shopify.local.json --apply --watch
```

### Use a workflow from the Store page

1. Start with [forecast-policy.json](../examples/shopify/forecast-policy.json) as the local policy, without a `today` key. Set the shop and enable only the capabilities you want. Run `SHOPIFY_TODAY=1 npm run playground` with the Shopify environment configured.
2. Open [Today](http://127.0.0.1:4321/store#today), enable sales and sync Shopify. Run a workflow such as `Maximize profit with $1,500 then check stock then preview storefront`. Choose **Finish**. With staging enabled, the terminal prints the parsed steps and a `--today=` flag. The UI continues to simulate. Undo, demo catalogs, CSV data, offline builds and the cloud preview do not stage workflows.
3. Copy the ID from that flag into the commands below. Inspect the interpreted steps, enabled policy actions and planned costs in the dry report. The parser recognizes a limited vocabulary and may ignore unrecognized wording. Only settings written in the brief transfer. Manual slider edits, bag contents and filters stay local.

```sh
ID=replace_with_the_printed_id
npm run shopify -- shopify.local.json --today="$ID"
npm run shopify -- shopify.local.json --today="$ID" --apply --watch
```

The workflow lives under `.shopify-state/<shop>/today/<id>.json` with its original text, shop and interpreted steps. Keep private information out of the brief. The worker checks the ID and loads the workflow at startup. A newly staged workflow has no effect on a running worker. Restart with the new ID to switch. The policy file still reloads each cycle. A failed handoff produces a browser console warning. No HTTP endpoint can start the worker or apply a workflow.

### How Today decides

- Every cycle uses one combined plan. An explicit profit, revenue or availability objective wins. Otherwise **stress test** chooses the highest modeled profit under a 25% demand decline, breaking ties by fewer unsold units then lower spend. **Today** uses the Owner recommendation, maximizing projected gross profit then minimizing spend. Other workflows retain the policy objective.
- For each variant, compare two weeks of recent demand against a longer weighted history on four successive held-out weeks. Switch to the recent window only after at least three wins, over 20% lower total absolute error and at least 28 units sold in four weeks. Actual outcome scoring still uses original sales. Stockouts can suppress the observed sales rate.
- A buying budget can lower the policy limit. A target can raise the minimum. Lead, buffer and demand override forecast assumptions. Repeated settings, conflicting objectives and out-of-policy amounts stop the cycle. **Check stock** uses the forecast minimum and incoming stock in the operator.
- **Surplus sale** without a number scales the discount from zero at target to the policy maximum at four extra weeks of projected sales. With no projected demand any surplus gets the maximum. **10% off surplus only** requests a fixed percentage. The margin floor, product tags and price restoration still apply. A workflow cannot raise the discount ceiling or lower the margin floor.
- **Find a product to feature** ranks products in the configured collection by daily gross profit on variants with stock above lead-time demand. Storefront preview and sorting steps are informational. They do not publish a theme.
- Inspect `report.json` under `today` for the selected plan, effective limits, changed forecast windows and featured variant. Staged IDs appear in the verified action log. This decision loop requires no hosted model.

Supplier purchases additionally require `--purchase`, a supplier gateway, buying tags and a monthly cap. See [purchasing](COMMERCE.md). Warehouse confirmation remains necessary for shipments and receipts. Browser Undo cannot reverse live writes.

## Plan and operate

The example starts with every live action disabled. Turn on the capabilities you need in the local policy, then run a dry cycle. The dry run reads Shopify and writes local reports. Check the planned changes, including all variants of tagged products.

```sh
# Read and plan once
npm run shopify -- shopify.local.json

# Execute one fresh cycle
npm run shopify -- shopify.local.json --apply

# Run immediately and repeat 15 minutes after each successful cycle
npm run shopify -- shopify.local.json --apply --watch
```

Each cycle reloads the policy and queues, checks shop identity and prepares an open-order report when enabled. Confirmed shipments take priority, followed by receipts and price changes. `maxWrites` caps total mutations per cycle. Set it to zero to defer all writes. Run one worker with persistent private storage. Stop with Ctrl+C between cycles. A failed cycle exits. Use a supervisor with failure alerts and inspect pending writes before restarting.

- **Pricing** applies to active products tagged exactly `sc:manage`. It changes the base variant price. It leaves market overrides and compare-at fields alone. Above the target, the operator discounts from the saved original price while respecting the configured gross margin percentage. At or below target it restores that original price. Missing cost or stock prevents a new markdown. Merchant edits are flagged. Shopify price mutations have no atomic price comparison, so avoid simultaneous editors.
- **Undo a campaign** by keeping the tag and pricing enabled, setting discount to zero and running until restores finish. Removing the tag or disabling pricing stops management without restoring prices. Preserve the state file to avoid applying a second discount to an already discounted price.
- **Replenishment** uses aggregate tracked quantities and unit costs for active products. The operator allocates the budget in cents per plan, starting with the lowest stock. Outstanding lines in the local purchase ledger reduce future needs. Supplier ordering requires the separate purchasing configuration and explicit purchase flag.
- **Orders** records payment, fulfillment and risk exceptions for review. Dispatch requires a paid, open, non-test order with an ACCEPT recommendation and an eligible fulfillment order. Incomplete risk data stays in review.

## Wake the operator from Shopify events

To refresh between scheduled cycles, set `SHOPIFY_WEBHOOK_PORT` to a free local port and `SHOPIFY_WEBHOOK_SECRET` to the app signing secret. Use `--watch` and forward only `POST /events/shopify` from an HTTPS endpoint to this loopback listener. Preserve the raw body, Shopify HMAC, topic and shop domain headers. Subscribe to any of `orders/paid`, `orders/cancelled`, `refunds/create` and `inventory_levels/update`. Do not expose the playground.

The listener verifies the signature, remembers up to 4,096 payload digests in memory and discards the body. Events request a fresh read. Bursts coalesce and cycles start at least one minute after the previous cycle completes. The 15-minute polling fallback still runs when quiet. Events can increase how often enabled policies execute. Test without write flags first.

## Connect warehouse events

Use the private directory `.shopify-state/<shop>.myshopify.com/`. Have your warehouse adapter replace each JSON array atomically after confirming the physical event. Missing files mean empty queues. A dry run proposes receipts without changing the catalog used for that run's pricing.

### Dispatch

Use the order GID from `report.json` to generate a template. Use the complete exact lines of one fulfillment order per shipment. Subsets, holds, stale timestamps and fulfillment orders over 100 lines require manual review. The template supports up to five fulfillment orders per order.

```sh
npm run --silent shopify -- dispatch gid://shopify/Order/123
```

After the carrier handoff, populate `company` and `number`, set `dispatched` to true and include the object in `dispatch.json`. Enable both `orders` and `fulfillment`. The operator matches the current Shopify line IDs and quantities and posts the tracking number with customer notification disabled. A stored fulfillment order ID prevents replay. This does not buy a shipping label or move a physical package.

### Receive inventory

Enable `receiving` and supply `receipts.json` with one unique lowercase UUID per confirmed receipt line. Replace the example IDs with the warehouse's inventory item and location GIDs. Never issue a new ID for a retry. Only send inventory that has not already been booked by another system.

```json
[
  {
    "id": "bea70e49-ac8a-453e-9cf4-434e81842fed",
    "inventoryItemId": "gid://shopify/InventoryItem/123",
    "locationId": "gid://shopify/Location/456",
    "units": 6,
    "confirmed": true
  }
]
```

The operator increments available inventory at that location, checks the returned adjustment and reloads inventory before planning. The UUID is both a local deduplication key and Shopify's idempotency key.

## Audit and recovery

- `report.json` and `reorder.csv` contain the last completed cycle. Prices, costs and budgets in JSON are integer cents. The CSV uses dollars. Catalog and order pagination stop above 10,000 entries each.
- `events.jsonl` records verified actions. `state.json` holds price baselines, completed IDs and any pending write. Back up this directory. Never run another copy with separate state against the same catalog.
- After a crash, stop all workers, back up the files and inspect any `pending` entry against Shopify. If the write demonstrably failed, remove only the pending entry. If it succeeded, record the corresponding price baseline and applied price, shipment ID or receipt in state before clearing pending. For a completed restore remove the saved price entry. Leave ambiguous cases paused. Remove a stale `operator.lock` only once the worker is stopped. Dry-run again before enabling writes.

The API is pinned to Shopify Admin GraphQL 2026-04. Review [price updates](https://shopify.dev/docs/api/admin-graphql/2026-04/mutations/productVariantsBulkUpdate), [inventory adjustments](https://shopify.dev/docs/api/admin-graphql/2026-04/mutations/inventoryAdjustQuantities) and [fulfillment creation](https://shopify.dev/docs/api/admin-graphql/2026-04/mutations/fulfillmentCreate) when upgrading. Run `node --test tests/shopify.test.js` for simulated API coverage and `npm run test:browser` for the local Store flow.
