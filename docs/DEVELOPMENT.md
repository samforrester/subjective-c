# Building with Subjective C

[Overview](../README.md) · [Source format](SPEC.md) · [Architecture](ARCHITECTURE.md) · [Provider API](PROVIDER_API.md)

The local compiler reads structured English and produces a manifest. A variant selects a layout, and the planner checks whether required actions are reachable through the application's registered components. The host owns the data and decides which actions can run.

## Run the reference app

```bash
git clone https://github.com/samforrester/subjective-c.git
cd subjective-c
npm ci
npm run dev
```

Open the URL printed by the CLI. The inspector lets you change the English source, user model, and novelty level in real time.

Build the static app with the following command.

```bash
npm run build
```

To inspect the compiler output without starting a browser, use the CLI.

```bash
npm run inspect
```

Run unit tests, contract and semantic checks, type checking and the reference build.

```bash
npm run check
```

Run the full release suite, including the browser tests, after `npm run browser:install`.

```bash
npm run release:check
```

## Create an app

From the repository root, run the scaffold command.

```bash
node packages/cli/bin/subjective.js init ../my-subjective-app
```

The following command sequence is intended for use after publication.

```bash
npm create subjective-c@latest my-app
cd my-app
npm install
npm run dev
```

The generated project has three main files.

```text
my-app/
├── app.subjective
├── subjective.config.js
└── package.json
```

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

The runtime emits a bubbling event when an authorized control runs. Handle the event in your application.

```js
window.addEventListener("subjective:action", (event) => {
  const { id, kind, variant, permission, destructive, confirmation } = event.detail;
  // Route the semantic action into your domain layer.
});
```

Permissioned actions do not emit this event unless the host's `authorizeAction` callback returns `true`. Destructive actions must also pass either the host's `confirmAction` callback or the runtime's accessible confirmation dialog. Authorization must still be repeated in the service that performs the mutation.

Pass preferences and theme tokens when mounting the runtime.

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

To replace the built-in deterministic compiler, supply a provider in your configuration.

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

See [`docs/COMPONENT_CONTRACTS.md`](COMPONENT_CONTRACTS.md) for the trusted registry and action model and [`docs/SECURITY_MODEL.md`](SECURITY_MODEL.md) for the current safety boundary.
