import test from "node:test";
import assert from "node:assert/strict";
import { compileStoreRoute as compile } from "../examples/playground/store/workflow.js";
import { dailySales } from "../examples/playground/store/catalog.js";
import { routes } from "../examples/playground/store/workflow.js";
test("Store workflows scope numbers and objectives per step", () => {
  for (const route of routes) assert.ok(compile(route, true).length >= 2);
  const [profit, buyer, shelf] = compile(
    "profit with $1,555.50 and a 21-day lead time and 3 days buffer demand 115% then check stock target 8 budget 0 → lowest price first",
    true,
  );
  assert.deepEqual(profit.patch, {
    mode: "Forecast",
    objective: "profit",
    lens: "executive",
    budget: "1555.5",
    lead: 21,
    buffer: 3,
    season: 115,
  });
  assert.deepEqual(buyer.patch, { mode: "Replenish", target: 8, budget: "0" });
  assert.equal(shelf.patch.interest, "price");
  assert.deepEqual(compile(routes[1], false)[0].patch, {
    mode: "Pricing",
    discount: 20,
    margin: 35,
    surplus: true,
  });
  assert.equal(compile("10% off", false)[0].patch.surplus, false);
});
test("Reject incomplete, conflicting and unsupported instructions", () => {
  for (const text of [
    "",
    "profit then",
    "revenue and profit",
    "profit $5 $10",
    "stock lead 7",
    "profit demand 132%",
    "-10% off",
    "check stock $-4",
    "sale 91% margin",
    "stock then refund",
    "not profit",
    "stock then publish",
    "profit $10k",
    "stock then ".repeat(5) + "today",
    "salesman",
    "profit lead 91",
    "preview storefront $500",
  ])
    assert.throws(() => compile(text, true), undefined, text);
  assert.throws(() => compile("check stock then profit", false), /Step 2.*sales history/);
});
const rows = [
  { sku: "A", index: 0 },
  { sku: "B", index: 1, id: "gid" },
];
const parse = (lines, items = rows) => dailySales("Date,SKU,Units\n" + lines, items);
test("Sales use UTC dates, exact IDs, repeated rows and a rolling window", () => {
  const { series, end } = parse("2024-02-29,A,3\n2024-01-04,A,88\n2024-01-05,B,1\n2024-02-29,A,4");
  assert.equal(end, "2024-02-29");
  assert.deepEqual(series.get(0), [...Array(55).fill(0), 7]);
  assert.equal(series.get("gid")[0], 1);
});
test("Bad sales cannot partially replace history", () => {
  for (const row of [
    "2025-02-29,A,3",
    "2024-02-29,C,2",
    "2024-02-29,A,-1",
    "2024-02-29,A,1.5",
    "2024-02-29,A,999999",
    "2024-02-29,A,1,2",
  ])
    assert.throws(() => parse("2024-02-29,A,1\n" + row));
  assert.throws(() => parse("2024-02-29,A,1", [...rows, ...rows]), /ambiguous/);
});
