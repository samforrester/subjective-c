# Subjective C playground

Run `npm ci` and `npm run playground` from the repository root. Open the printed address (normally `http://127.0.0.1:4321`). No provider account is needed.

![The same six projects in the guided grid, mobile list and expert table](../../docs/assets/playground.png)

The same server hosts [Canvas](../../docs/CANVAS.md) at `/canvas` and [Today](../../docs/COMMERCE.md#today) at `/store#today`. Use the root page for the walkthrough below.

## A two-minute walkthrough

1. Choose Projects. Compare the introductory grid, mobile list and expert table. Open a record in any view and save it. Turn on **Saved only** in another view.
2. Enter `expert then search "brand"` in Assistant. Select **Plan**, then approve each step. The expert table now contains the matching record. Clear the search box to restore the full list.
3. Try `mobile then create "New identity"`. The second step opens a draft. Only **Create** adds it. Cancelling the form discards it.
4. Enable **Memory**, then select **Use view** in the mobile panel. Reload and click **My view**. The mobile panel is selected. **Compare all** restores the other two. **Memory → Forget choices and turn off** removes the history.
5. Compile your own brief. Use **Edit records** to copy the current names into an editable section. **Inspect** downloads the manifest, three variants, trusted plans and action catalog as JSON.

```text
# Fieldwork
A recipe collection. Add, search, sort and filter recipes.
## Records
- Apricot tart
- Lemon pasta
- Chickpea stew
```

The final Records section accepts up to 50 names of at most 80 characters each. Its contents stay outside the compiler. Compiling a new brief or reloading resets the demo records and saved flags. The export includes the product brief, so review it before sharing.

## What changes

Each panel uses a deterministic core variant and a checked plan. The playground renders the collection component and controls, with three purpose-built presentations. Context is simulated. It does not infer a person's identity. The English compiler recognizes a limited set of domains. Unknown domains get generic items. The interactive action set is create, search, filter by saved and sort by name. Other recognized capabilities are listed below the views.

Memory is off by default. When enabled, only the last ten explicit view IDs are stored under `subjective-c:playground:views:v1` on this origin. Frequency determines the preferred view, with recency breaking ties. Agent suggestions, record opens and searches never vote.

## Optional model connection

Use Node 22 or newer for the isolated SDK example. From the root run `npm ci --prefix examples/ai-sdk` and `npm test --prefix examples/ai-sdk`. Set `SUBJECTIVE_MODEL` to an AI Gateway model ID and supply `AI_GATEWAY_API_KEY` through the server environment. Restart `npm run playground` and open the printed loopback URL. Check the remote option to use it. Requests may incur provider charges.

The browser sends the compiled source without the Records section and the goal to the local server. The server rebuilds the catalog and sends only the public intent vocabulary and goal to the model. A quoted search or draft value stays in the browser. Other goal text reaches the provider. Model replies can propose one to five known IDs or abstain. Both server and browser check the IDs. Recompiling or changing the request cancels pending proposals. A provider failure leaves the current views intact.

The server is a development example. The `--preview` flag binds port 3000 on all interfaces with remote planning disabled. Do not expose a paid model endpoint publicly without authentication, quotas and monitoring.

## Verification

`npm run test:browser` runs the Same SF and playground suites. The latter uses a local test provider to exercise approval, validation and cancellation. The optional SDK tests use a mock language model through the actual HTTP handler. Live provider behavior depends on the selected model.
