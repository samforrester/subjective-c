# Subjective C

> **Intent in. Interface out.**

Subjective C is an experimental, open-source framework for building interfaces from product intent instead of fixed pixels. You describe what the product should accomplish, what must stay familiar, what should adapt, and how it should feel. The compiler turns that English into an inspectable manifest. The runtime then creates a constrained UI interpretation from declared intent, searches, in-session behavior, device context, and explicit preferences.

It is not random UI generation. It is **bounded variation with stable semantics**. The “C” is the compiler between human intent and a valid interface interpretation.

![Orbit running as a command-center interpretation with the Subjective C inspector open](docs/assets/orbit-preview.png)

## Store

[Run Today through the Shopify operator](docs/SHOPIFY.md#run-today-with-the-operator). Use a policy brief or stage a completed workflow with `SHOPIFY_TODAY=1 npm run playground`. The operator tests demand windows per SKU, compares buying strategies and runs enabled operations against fresh Shopify data.

Open [Today](http://127.0.0.1:4321/store#today) in the playground or open `dist/canvas/Today.html` after `npm run build:canvas`. Switch between Owner, Buyer, Finance and Growth. Try **Maximize profit with $1,500 then check stock then preview storefront**. [Load your own daily sales](docs/COMMERCE.md#today) to run the same simulation offline.

[Compare three buying plans](http://127.0.0.1:4321/store#forecast) after starting the playground. Try a $2,000 scenario, test a 25% decline in demand, and download the selected reorder list. The [decision guide](docs/COMMERCE.md#review-five-perspectives) covers the offline version, outcome tracking and optional five-tool AI brief.

[Forecast demand and personalize a Shopify storefront](docs/COMMERCE.md). Open **Forecast** in Store to model a buying budget with eight weeks of demo sales. Change the objective or lead time and download the resulting order plan. The operator also supports manual collection ranking and an optional supplier gateway.

[Connect Shopify and run the operator](docs/SHOPIFY.md) to sync an active USD catalog, automate tagged pricing and restoration, allocate a buying budget, review orders, and post warehouse-confirmed shipments and receipts. Run a dry cycle with `npm run shopify -- shopify.local.json`. Live writes require the corresponding policy settings and `--apply`.

Run `npm ci` and `npm run playground`, then visit [Store](http://127.0.0.1:4321/store). Try a sale on the demo catalog or bring a Shopify product CSV. Set a margin floor, protect low stock, allocate a buying budget and put products in the preview bag. All five views share one scenario. **Remember my views** optionally opens your most frequent view on future visits.

- **Pricing** exports the original product columns and rows with adjusted variant prices. Use a trusted source file. Original cells, including spreadsheet formulas, carry through. Check compare-at pricing and any market-specific price fields separately. Search filters the display only.
- **Replenish** exports a proposed order. Set a target above zero. A budget limits spending to known costs, allocating one unit per eligible variant each round, lowest stock first. Blank stock is excluded. The quantity column represents one inventory pool.
- **Storefront** previews prices and a local bag. Demo images are bundled. Imported products use initials. No checkout, inventory writes or Shopify credentials are involved.

Use a comma-separated Shopify export with Handle, Title and Variant Price. Include Cost per item and Variant Inventory Qty for margin and stock planning. The simulator assumes USD, supports up to 10,000 priced variants and 16 MB, and runs locally. Reloading clears the catalog and scenario. Run `npm run build:canvas` to use `dist/canvas/Store.html` offline.

## Canvas

[Open the Canvas guide](docs/CANVAS.md) to edit one collection through an Apple-style grouped list, Figma SDS cards and a Geist table. Run `npm ci`, then `npm run playground` and visit `/canvas`. Import a CSV, then choose **Adaptive layout…** to switch views by task and screen width. Choose **Export** for a working offline HTML file.

Run `npm run build:canvas` to generate the offline editor and a ready-to-use example in `dist/canvas/`. Open `Adaptive-Inventory.html`, choose **Auto → Compare values**, apply the change and narrow the window.

![Subjective C Canvas](docs/assets/canvas.png)

## Compare three live interfaces

Run `npm ci` and `npm run playground` to compile a product brief into a guided grid, a mobile list and an expert table. Try `expert then search "brand"` in the assistant. Approve the two steps and see the table change. [The playground guide](examples/playground/README.md) covers your own data, opt-in memory and the optional model connection.

![Three live interpretations sharing the same project data](docs/assets/playground.png)

## Try a changing goal

In the Same SF demo, choose **Hike then dinner then dancing**. Preview the stops, switch between views, and undo a change. Press **/** to find any of the 22 places from any step. The [journey guide](docs/JOURNEYS.md) covers local planning, the optional Vercel AI SDK adapter and the research behind the design.

## The idea

Traditional frontend code says:

```text
Put this 40px button here. Use this grid. Keep this panel on the left.
```

Subjective C says:

```subjective
# Orbit

Build a calm command center for a small product team.

## Must
- Make creating a project obvious
- Keep search available
- Preserve the wording of important actions

## Adapt
- New users should see more guidance
- Power users should get denser information

## Avoid
- Decorative variation that hurts accessibility
```

That source compiles into a stable intent manifest. A policy engine then chooses a layout, density, component forms, copy style, and visual treatment while preserving required actions, labels, semantics, keyboard shortcuts, and accessibility constraints.

## What is included in the current alpha

- A dependency-free English-to-manifest compiler
- A deterministic seeded variation engine
- An evidence-scored visitor model for declared intent, search, and in-session behavior
- Adaptive data layers that change hierarchy and content without changing canonical URLs or action contracts
- Six layout families and four collection representations
- Novice, returning, expert, mobile, contrast, and motion contexts
- Stable anchors for brand, actions, labels, semantics, and shortcuts
- Trusted component and permission-aware action contracts
- Application-owned component packages and validated theme-token contracts
- A serializable plan that proves required capabilities remain reachable
- Stable context assignments by default, with explicit reinterpretation
- A browser runtime with generated navigation, metrics, collections, activity, search, dialogs, and semantic action events
- A React 19 adapter with managed state, trusted host callbacks, Suspense data, and static server output
- Interactive React hydration that preserves matching server-rendered DOM identity
- Nested route contracts with abortable parallel loaders and React outlets
- Typed form and mutation contracts with validation and policy enforcement
- An in-browser inspector that can edit and recompile the source
- Persisted density, motion, and contrast preferences that survive reinterpretation
- Runtime permission authorization and destructive-action confirmation gates
- Structured manifest, registry, permission, and plan diagnostics
- A CLI with `init`, `dev`, `build`, `inspect`, and `doctor`
- Atomic static builds with guarded output paths and no framework runtime dependency
- A provider API for replacing the local compiler with an external model
- Unit, semantic, security, browser, accessibility, package-budget, and benchmark gates
- JSON schemas, RFCs, contribution files, and a reference application

Subjective C uses a local heuristic compiler by default, so the repository works without an API key or network request. The provider interface is where more capable compilers can plug in.

## Run the reference app

```bash
git clone https://github.com/samforrester/subjective-c.git
cd subjective-c
npm ci
npm run dev
```

Open the URL printed by the CLI. The inspector lets you change the English source, user model, and novelty level in real time.

Build the static app:

```bash
npm run build
```

Inspect the compiler output without starting a browser:

```bash
npm run inspect
```

Run every test and produce the reference build:

```bash
npm run check
```

Run the complete alpha release gate (after `npm run browser:install` locally):

```bash
npm run release:check
```

## Create an app

From this monorepo:

```bash
node packages/cli/bin/subjective.js init ../my-subjective-app
```

Once the packages are published, the intended flow is:

```bash
npm create subjective-c@latest my-app
cd my-app
npm install
npm run dev
```

A Subjective C app is deliberately small:

```text
my-app/
├── app.subjective
├── subjective.config.js
└── package.json
```

## Architecture

```text
app.subjective
      │
      ▼
┌──────────────────────┐
│ compiler / provider  │  English → intent manifest
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ visitor model        │  searches + choices + session behavior → intent evidence
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ policy + variant     │  manifest + visitor intent + context → interpretation
│ engine               │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ trusted planner      │  interpretation + registry → verified plan
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ browser runtime      │  verified plan + data → semantic UI
└──────────┬───────────┘
           │
           ▼
   subjective:action      generated UI → application behavior
```

The important boundary is the manifest. A compiler may be heuristic, model-backed, human-authored, or domain-specific. The runtime does not care as long as the manifest validates.

The reference app is a single San Francisco discovery URL. Searching for a sunset hike, drinks with friends, dancing, an Italian date, or a family day changes the page's hierarchy, copy, metrics, places, and visual interpretation. The evidence is session-scoped, inspectable through **Why this view?**, and resettable. It deliberately does not infer demographic or sensitive traits.

## Stable versus subjective

Subjective C separates the interface into two categories.

**Stable anchors** protect muscle memory and trust:

- Brand identity and product name
- Primary action semantics and wording
- Navigation labels and domain terminology
- Keyboard shortcuts
- Accessibility and contrast requirements
- Destructive-action safety

**Subjective composition** may change:

- Card, row, table, or board representation
- Information density
- Section order within policy limits
- Guidance and copy length
- Navigation orientation
- Visual rhythm, radius, palette, and motion

The long-term goal is not “a new UI every refresh.” The goal is an interface that can select the best valid interpretation for a person, task, device, and moment.

### One source, different contexts

<img src="docs/assets/orbit-expert.png" alt="A dense expert interpretation of Orbit using a dark spatial board" width="720"> <img src="docs/assets/orbit-mobile.png" alt="A guided novice interpretation of Orbit on mobile" width="220">

Both screenshots were compiled from the same `app.subjective` file. The expert context receives a dense spatial board; the mobile novice context receives a guided vertical flow. The product semantics and primary action remain stable.

## CLI

| Command | Purpose |
| --- | --- |
| `subjective init [dir]` | Scaffold a new app |
| `subjective dev [dir]` | Compile, serve, watch, and live reload |
| `subjective build [dir]` | Emit a static app to `dist/` |
| `subjective inspect [file]` | Print the manifest and sample interpretations |
| `subjective doctor [dir]` | Verify the local setup |

## Packages

| Package | Responsibility |
| --- | --- |
| `@subjective-c/core` | Parsing, validation, providers, variants, component/action contracts, verified plans |
| `@subjective-c/runtime` | Browser rendering, interaction, devtools, semantic action events |
| `@subjective-c/react` | React provider/root bindings, static server output, routing, data, form, and mutation contracts |
| `subjective-c` | CLI, static builds, dev server, project scaffolding |
| `create-subjective-c` | `npm create` application bootstrapper |

## Semantic actions

Generated composition must not own business logic. The browser runtime emits a bubbling event whenever a generated control is used:

```js
window.addEventListener("subjective:action", (event) => {
  const { id, kind, variant, permission, destructive, confirmation } = event.detail;
  // Route the semantic action into your domain layer.
});
```

Permissioned actions do not emit this event unless the host's `authorizeAction` callback returns `true`. Destructive actions must also pass either the host's `confirmAction` callback or the runtime's accessible confirmation dialog. Authorization must still be repeated in the service that performs the mutation.

Runtime preferences and application theme tokens are explicit inputs:

```js
mountSubjective(target, {
  manifest,
  variant,
  plan,
  preferences: { density: "compact", motion: "reduced" },
  themeTokens: { accent: "#4422aa", "header-height": "72px" },
  callbacks: {
    authorizeAction: ({ permission }) => session.permissions.includes(permission),
    onPreferenceChange: (preferences) => preferenceStore.save(preferences)
  }
});
```

This keeps “what the action means” stable even when “how the action is presented” changes.

## Provider API

The default compiler is local and deterministic. A provider can replace it:

```js
export default {
  provider: {
    name: "my-compiler",
    async compile(source, options) {
      const manifest = await compileWithYourModel(source, options);
      return manifest;
    }
  },
  providerFallback: true
};
```

Provider output is validated before planning or rendering. If the provider fails and fallback is enabled, the local compiler produces the build instead.

See [`docs/COMPONENT_CONTRACTS.md`](docs/COMPONENT_CONTRACTS.md) for the trusted registry and action model and [`docs/SECURITY_MODEL.md`](docs/SECURITY_MODEL.md) for the current safety boundary.

## Status

This is an alpha and a serious prototype, not a production recommendation. The current compiler understands structured English and common product vocabulary; it does not yet reason deeply about arbitrary domains. The alpha now enforces plan reachability, trusted component/action packages, fail-closed client authorization, destructive confirmation, safe preferences and tokens, React host and hydration boundaries, output-path safety, provider validation, deterministic assignments, and automated accessibility checks. Production use still needs additional framework adapters, streaming interpretation policy, service-side policy integration, telemetry and privacy design, independent security review, and user research on trust and muscle memory.

Read [`docs/ROADMAP.md`](docs/ROADMAP.md) for the path forward and [`docs/RFC-0001-INTENT-FIRST-UI.md`](docs/RFC-0001-INTENT-FIRST-UI.md) for the original technical proposal.

## Contributing

Start with [`CONTRIBUTING.md`](CONTRIBUTING.md), then open an issue or RFC before making a large architectural change. The project is intentionally provider-neutral and application-framework-neutral.

## License

MIT.
