import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSheet, sheetDocument, exportSheet } from "../../../examples/playground/canvas/csv.js";

test("CSV maps quoted fields and round trips currency and flags", () => {
  const sheet = parseSheet(
    'Title,Category,Price,Starred\r\n"Camera, compact",Photo,"$1,299.50",yes\r\nWatch,Accessories,0,no',
  );
  const doc = sheetDocument(sheet, sheet.mapping, "Orders");
  assert.equal(doc.rows[0].amount, "1299.50");
  assert.equal(doc.rows[1].amount, "0");
  assert.equal(doc.rows[0].saved, true);
  const back = parseSheet(exportSheet(doc.rows));
  assert.deepEqual(sheetDocument(back, back.mapping, "Orders"), doc);
  assert.match(exportSheet([{ name: "=1+1" }]), /'=1/);
});
test("wrong mappings and bad rows are rejected before adding a page", () => {
  const sheet = parseSheet("Name,Price\nfirst,12\nsecond,1.2.3");
  assert.throws(() => sheetDocument(sheet, sheet.mapping, "Orders"), /Row 3/);
  assert.throws(() => sheetDocument(sheet, { ...sheet.mapping, amount: 0 }, "Orders"), /separate/);
  assert.throws(() => parseSheet("name\n" + "task\n".repeat(51)));
});
