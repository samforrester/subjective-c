# ![Subjective C — Intent in. Interface out.](docs/assets/cover.png)

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a>　·　
  <a href="#one-store-four-perspectives">Today</a>　·　
  <a href="docs/SHOPIFY.md">Shopify operator</a>　·　
  <a href="docs/DEVELOPMENT.md">Developer guide</a>　·　
  <a href="docs/ROADMAP.md">Roadmap</a>
</p>

**Subjective C is an open-source framework for interfaces that adapt to the task at hand.** Write a product brief in structured English, define which actions must stay available, and let the runtime choose how to present them.

A buyer opens the store and sees which products will sell out before delivery. Finance opens the same store and sees how much cash the next order will tie up. Both work from the same catalog, sales history and budget.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/today.png">
  <img src="docs/assets/roles.gif" alt="Today switches between Owner, Buyer, Finance and Growth. The sales chart, stock risks, buying plan and shelf picks move with the selected role." width="100%">
</picture>

<p align="center"><sub>Today · Studio Supply demo data · <a href="docs/assets/today.png">Static view</a> · <a href="docs/COMMERCE.md">Explore the numbers</a></sub></p>

## Quick start

Use Node.js 20.11 or newer. The demos run locally with sample data and need no API keys.

```sh
git clone https://github.com/samforrester/subjective-c.git
cd subjective-c
npm ci
npm run playground
```

| Open locally | Try this first |
| --- | --- |
| **[Today](http://127.0.0.1:4321/store#today)** | Switch from Owner to Buyer. Open the first at-risk product to check its stock. |
| **[Playground](http://127.0.0.1:4321/)** | Save a project in the grid. Turn on **Saved only** in the table. |
| **[Canvas](http://127.0.0.1:4321/canvas)** | Edit one price and watch the list, cards and table update together. |

For an offline copy, run `npm run build:canvas` and open `dist/canvas/Today.html`. Try your own data with the [product and sales CSV guide](docs/COMMERCE.md#import-daily-units).

## One store, four perspectives

**Owner** compares buying strategies. **Buyer** tracks stockouts. **Finance** stress-tests demand. **Growth** finds products with enough stock to promote.

Choose **Buying plan** in Today or type the following request and select **Preview steps**.

> Maximize profit with $1,500 then check stock then preview the storefront

![A three-step workflow preview with a $1,500 buying budget](docs/assets/workflow.png)

Start the workflow and open **Finance** in Forecast. With the demo catalog, the profit plan spends **$1,462** on 16 units. If demand falls 25%, projected additional gross profit drops from **$1,534 to $945**. Change the budget to compare outcomes or undo the whole workflow.

### Run it against Shopify

The browser simulates changes. The [Shopify operator](docs/SHOPIFY.md#run-today-with-the-operator) can run a finished workflow or a [headless policy](examples/shopify/today-policy.json) against a connected USD store. It fetches fresh data each cycle, tests demand windows per SKU and accounts for inbound purchases.

After [configuring credentials and a local policy](docs/SHOPIFY.md#connect-a-store), start with a dry run.

```sh
npm run shopify -- shopify.local.json
```

Live changes require enabled policy capabilities and `--apply`. The operator supports tagged markdowns and price restoration, collection ranking, warehouse-confirmed shipments and receipts, and separately enabled supplier orders. Read the [operating guide](docs/SHOPIFY.md#plan-and-operate) before enabling writes.

## One brief, three interfaces

![The Playground presents the same design projects as a guided grid, a mobile list and an expert table](docs/assets/playground.png)

The [playground](examples/playground/README.md) compiles one brief into three views. Try `expert then search "brand"` in the assistant. The table takes focus and filters the same project records you were browsing in the grid.

For a visual editor, open [Canvas](docs/CANVAS.md). Its grouped list, Figma Simple Design System cards and Geist table share one collection. Export an adaptive page as a standalone HTML file.

<details>
<summary><strong>See the Canvas editor</strong></summary>

![Canvas with three editable presentations of one inventory](docs/assets/canvas.png)

</details>

## How it works

The **C** stands for compiler. The source file describes the product, the constraints and the places where the interface can adapt. Here’s an excerpt from [Same SF](examples/orbit/app.subjective), the reference app.

```text
# Same SF

## Must
- Keep search for places obvious
- Keep the canonical URL unchanged when the experience adapts
- Preserve place identity, factual data, and action semantics across interpretations
- Explain why the current view changed and let the visitor reset it
```

1. **Compile.** The local compiler turns the brief into an inspectable manifest. A [provider](docs/PROVIDER_API.md) can supply a different compiler.
2. **Adapt.** Searches, explicit choices, device context and preferences inform layout, density and content order.
3. **Verify.** The planner checks required actions against the application's [component and action contracts](docs/COMPONENT_CONTRACTS.md).
4. **Render.** The browser runtime or React adapter presents the plan. The host application owns authorization and business logic.

Run `npm run dev` and choose **Hike then dinner then dancing** in Same SF. Switch stops, then press **/** to find any of the 22 places. The [journey guide](docs/JOURNEYS.md) explains how the full catalog stays reachable.

## Developer resources

| Goal | Start here |
| --- | --- |
| Build an app | [Developer guide](docs/DEVELOPMENT.md) · [Source specification](docs/SPEC.md) · [CLI](packages/cli) |
| Integrate a runtime | [Core](packages/core) · [Browser](packages/runtime) · [React 19](packages/react) |
| Understand the design | [Philosophy](docs/PHILOSOPHY.md) · [Architecture](docs/ARCHITECTURE.md) · [Original RFC](docs/RFC-0001-INTENT-FIRST-UI.md) |
| Evaluate or contribute | [Security model](docs/SECURITY_MODEL.md) · [Roadmap](docs/ROADMAP.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) |

**Alpha software.** The built-in compiler recognizes structured English and a limited vocabulary. The demos use illustrative data. Test integrations on a development shop before connecting a production store.

[MIT license](LICENSE) · [CI results](https://github.com/samforrester/subjective-c/actions/workflows/ci.yml)
