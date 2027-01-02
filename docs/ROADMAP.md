# Roadmap

## Current examples on main

The examples explore three ways an interface can respond to a change in intent.

| Question | Example | What you can test |
| --- | --- | --- |
| Can a task change mid-session? | [Same SF](JOURNEYS.md) | Switch from a hike to dinner and find a place from the previous view. |
| Can a collection change layout without losing edits? | [Canvas](CANVAS.md) | Edit a field, switch between cards and a table, then export the collection. |
| Can a workflow carry over to operations? | [Today](SHOPIFY.md#run-today-with-the-operator) | Stage a brief, inspect the dry run and compare decisions against fresh Shopify data. |

The milestones below track the framework. The examples above are available from source.

## 0.1 — Architecture proof

Implemented in this repository:

- Local English compiler
- Versioned manifest
- Seeded variation engine
- Browser runtime and inspector
- Static build and development server
- Provider interface and fallback
- Reference application
- Tests, schemas, docs, and open-source scaffolding

## 0.2 — Safety and component contracts

Implemented in the alpha:

- Component and action registries
- Runtime capability declarations and trusted plans
- Required-action reachability checks across context/novelty cohorts
- Permission and destructive-action metadata
- Stable context-derived assignments with explicit reinterpretation
- Atomic builds and guarded output paths
- Provider markup hardening
- Browser, accessibility, semantic, benchmark, doctor, and release gates
- Application-owned component packages and theme-token contracts
- Fail-closed runtime authorization and destructive-action confirmation
- Persisted density, motion, and contrast preference UI
- Structured manifest, registry, permission, and plan diagnostics

Still planned: richer domain extraction and application-specific diagnostic extensions.

## 0.3 — Framework adapters

Implemented in the first 0.3 alpha:

- React 19 provider and runtime-root adapter
- Static server-rendering primitive
- Interactive hydration without replacing matching server DOM
- Routing and nested layouts
- Abortable parallel data loading contracts
- Form and mutation contracts
- Suspense boundary for already-started data promises

Still planned:

- Additional framework adapters
- Streaming interpretations without layout shift

## 0.4 — Evaluation

- Extended accessibility evaluation and manual assistive-technology studies
- Muscle-memory and task-completion studies
- Variant quality scoring
- Snapshot and semantic regression tests
- Experiment assignment and analytics hooks
- Privacy-preserving feedback signals

## 0.5 — Compiler ecosystem

- Official remote-provider protocol
- Domain-specific compiler packs
- Manifest migrations
- Policy linting
- Visual diff tooling
- Source-to-manifest explanation traces

## 1.0 — Production contract

The project should not call itself production-ready until it has stable schemas, policy verification, security review, migration guarantees, framework integration, accessibility evidence, and real user research on adaptive-interface trust.
