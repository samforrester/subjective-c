# When the same person changes their mind

On Saturday afternoon someone wants a trail, dinner and music. A visitor model that picks one winning intent loses two thirds of that request. A model that learns "outdoors person" may still be showing trail conditions at dinner. The useful unit of personalization here is the current task.

## How the project got here

- [The early alpha](https://github.com/samforrester/subjective-c/commit/36cccf0) put compilation and a policy check between English and the DOM. [The philosophy](PHILOSOPHY.md) separates truth, policy and expression.
- [React hydration](https://github.com/samforrester/subjective-c/pull/4) made continuity concrete by preserving matching server DOM. [The SF atlas](https://github.com/samforrester/subjective-c/pull/7) made the range of expression visible.
- [Intent adaptation](https://github.com/samforrester/subjective-c/pull/15) added evidence and experience layers. The [Same SF brief](../examples/orbit/app.subjective) also promises continued access to inventory. Replacing the four featured items used to replace the searchable inventory too.

The design bet is that people will accept larger changes in presentation when they can predict the next view, reverse the change and still retrieve a familiar item. This is a hypothesis to test with people.

## Try the reference app

Run `npm ci` and `npm run dev` at the repository root. Choose **Hike then dinner then dancing**. The preview shows one featured place per step. Pick Outside mode, press **/** and search for **Sotto Mare**. Open it without leaving the trail view. Switch to North Beach date and use **Undo**. The page URL, action contract and searchable catalog stay stable.

[Desktop preview](assets/journey-desktop.png) · [Mobile preview](assets/journey-mobile.png) · Both captures use `?seed=demo` with reduced motion.

Orbit uses 22 sample records. Times, weather and transit figures are illustrative. The sequence does not check opening hours, route feasibility or availability.

## Host contract

Set `adaptation.journeys: true` in a CLI project with an adaptive hero, intents and experience layers. The local planner recognizes “then”, “followed by”, “after that” and →. It scores each clause independently against the existing keyword vocabulary. A single match switches directly. A sequence opens a preview. Empty, tied, unknown or overlong requests leave the current selection intact. This heuristic can misread negation, substrings and complex phrasing.

```js
import { planJourney, validateJourney } from "@subjective-c/core";
import orbit from "./examples/orbit/subjective.config.js";

const local = planJourney("hike then dinner", orbit.adaptation);
const checked = validateJourney({ steps: ["outdoors", "north-beach"] }, orbit.adaptation);
```

The generated page also accepts `window.SubjectiveC.previewJourney(checked)`. Only one to five catalog IDs are legal. The runtime derives the labels and featured items from the host. Invalid proposals throw before the preview changes. An agent proposal always requires a step selection, even for one step. Never expose the browser's general window or action callbacks as model tools.

The active journey holds its position during passive item views. Up to ten prior views live in memory. Reloading clears the sequence and undo history. The selected visitor model follows the configured storage policy. **Why this view? → Reset my view** clears both. New explanations use matching catalog keywords. Existing storage may still contain explanations from older builds until reset.

For full-inventory search, supply `data.catalog` with the authorized items and keep `items` as the featured subset. The renderer uses `id` or a unique name to exclude featured items from the additional rows. Only ship data the current viewer may access. A static build embeds all experience layers.

## External work and what to borrow

- [Vercel json-render](https://github.com/vercel-labs/json-render) constrains generated specifications with an application catalog. Here the smallest useful vocabulary is just the public intent IDs.
- [Google A2UI](https://github.com/google/A2UI) separates a declarative message from client rendering. Here the message can suggest an order while the existing planner, permissions and renderer stay in charge.
- [Vercel AI SDK structured output](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data) accepts a JSON schema. The [optional server example](../examples/ai-sdk/propose.js) uses that API and validates the result again in core. No external model runs by default.

To test the optional example after root setup, run `npm ci --prefix examples/ai-sdk` and `npm test --prefix examples/ai-sdk` using Node 22 or newer. The test uses a mock language model. In a trusted server handler call `proposeJourney({ model, config: orbit.adaptation, request, abortSignal })` with the host's configured model. Return the result to the client. Discard stale responses and call previewJourney only for a current non-null proposal. Disclose remote processing before sending a request. Keep credentials on the server.

## Next experiment

Compare the existing single-intent experience with journeys on the same tasks. Ask participants to find a trail, retrieve a dinner option without switching, change plans and restore the trail. Record completion, wrong turns, time to recover and whether they could predict what would change. Use consented aggregate counts without query text. Check keyboard and screen-reader users separately. Keep the feature opt-in until those results support a wider rollout.
