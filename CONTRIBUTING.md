# Contributing

Subjective C is an architectural experiment. Contributions should make the system more understandable, reproducible, safe, and useful rather than merely increasing visual randomness.

## Setup

```bash
npm ci
npm test
npm run build:example
npm run dev
```

The repository requires Node.js 20.11 or newer.

## Repository layout

- `packages/core`: compiler, validation, providers, and variant engine
- `packages/runtime`: browser renderer, styles, interactions, and inspector
- `packages/cli`: scaffolding, builds, dev server, and inspection tools
- `packages/create-subjective-c`: `npm create` bootstrap command
- `packages/react` provides the React adapter
- `examples/orbit` contains the Same SF reference app
- `examples/playground` contains the comparison playground, Canvas and Store
- `examples/shopify` contains the operator and sample merchant policies
- `docs`: architecture, specification, RFCs, and roadmap
- `schemas`: machine-readable manifest and variant schemas

## README images

After `npm ci`, install Chromium with `npm run browser:install` and make sure `ffmpeg` and `ffprobe` are on your path. Run `node scripts/docs-images.mjs` from the root to rebuild the cover, Playground, Canvas, Today, workflow and finance screenshots and the role walkthrough in `docs/assets/`.

Edit [the cover source](scripts/docs-cover.html) for the wordmark or illustration. The screenshots use the local demo server with no Shopify connection. Check all four roles after layout changes and keep the static image available for readers who prefer reduced motion.

## Change process

Small bug fixes may go directly to a pull request. Open an issue or RFC before changing manifest semantics, provider contracts, variation policy, stable anchors, or the runtime action model.

Every behavior change should include a test. Variant changes should remain deterministic for a seed. Runtime changes should preserve semantic HTML and keyboard access.

## Design principles

- Prefer manifest changes over hidden runtime heuristics.
- Keep domain behavior separate from generated composition.
- Never make required or destructive actions harder to find for novelty.
- Add explanation whenever the runtime makes a consequential choice.
- Keep the core dependency-free unless a strong case is documented.
- Treat accessibility as policy, not polish.

## Pull requests

Explain the user problem, the invariant being protected, the new behavior, test coverage, and any compatibility impact. Include screenshots or seed values for visual changes when possible.
