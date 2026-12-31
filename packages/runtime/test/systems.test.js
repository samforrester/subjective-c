import assert from "node:assert/strict";
import test from "node:test";
import { renderSystemCollection } from "@subjective-c/runtime/systems";
import { buildProduct } from "../../../examples/playground/product.js";
import { catalog } from "../../../examples/playground/canvas/model.js";

const { panels } = buildProduct(catalog);
test("system adapters keep IDs and encode host data across the same product", () => {
  const row = { id: 32, name: "A < B & C", detail: "<b>text</b>", amount: 0 };
  for (const { plan } of panels) {
    const markup = renderSystemCollection(plan, [row]);
    assert.ok(markup.includes('data-do="edit:32"'));
    assert.ok(markup.includes("A &lt; B &amp; C"));
    assert.ok(markup.includes("$0"));
    assert.ok(!markup.includes("<b>text</b>"));
    assert.throws(() => renderSystemCollection(plan, [row, row]));
    assert.throws(() => renderSystemCollection(plan, [{ ...row, id: -1 }]));
  }
});
test("unrecognized slots never silently switch to another system", () => {
  assert.throws(() =>
    renderSystemCollection(
      { slots: { collection: { variant: "grid", componentId: "collection-table" } } },
      [],
    ),
  );
});
