# @subjective-c/runtime

The dependency-free browser renderer for Subjective C.

```js
import { createPreferenceStore, hydrateSubjective, mountSubjective } from "@subjective-c/runtime/browser";

const preferences = createPreferenceStore();

mountSubjective(document.querySelector("#app"), {
  manifest,
  variant,
  plan,
  data,
  preferences: preferences.load(),
  themeTokens: { accent: "#4422aa" },
  callbacks: {
    onRegenerate() {},
    onContextChange(context) {},
    onVisitorSignal(signal) {},
    onAdaptationReset() {},
    onPreferenceChange: (next) => preferences.save(next),
    authorizeAction: ({ permission }) => currentUser.permissions.includes(permission)
  }
});
```

The runtime emits a bubbling `subjective:action` custom event only after trusted-plan, permission, and destructive-confirmation gates pass, so application code can keep domain behavior separate from generated composition. Services must still enforce authorization at the mutation boundary.

When `data.hero` and `data.adaptation` are present, the runtime renders a conversational intent surface with prompt controls, a transparent **Why this view?** disclosure, and a reset action. The host owns evidence scoring and data resolution; the runtime only renders trusted state and emits visitor signals.

When the server has already emitted `renderSubjectiveMarkup(state)`, call `hydrateSubjective(target, state)` to attach the same interaction boundary without replacing matching DOM. Manifest or variant mismatches fall back to a fresh client render by default; pass `{ fallback: false }` for strict rejection.

## System collections

Use the optional renderer with a plan from `createSubjectivePlan` and the default registry.

```js
import { renderSystemCollection } from "@subjective-c/runtime/systems";
import "@subjective-c/runtime/systems.css";

const html = renderSystemCollection(plan, [
  { id: 1, name: "Camera", detail: "Photo", amount: 119, saved: true }
]);
```

The plan's collection slot selects grouped rows, SDS cards or a Geist-style table. Other slots, unknown component IDs and duplicate record IDs are rejected. Records use nonnegative integer IDs, text names and optional detail, USD amount, trusted image URL and saved flag. The returned markup exposes button requests via `data-do="edit:1"` and `data-do="save:1"`. The host handles authorization, confirmation, storage and rerendering. Rendering alone performs no mutation.

Load the CSS in a modern browser with CSS scope support. The stylesheet imports Figma SDS global tokens and primitive classes. Isolate it in a separate document if the host uses conflicting class names. Provide Inter, Geist and GeistMono fonts for matching typography. See [Canvas](../../docs/CANVAS.md) for a complete host.
