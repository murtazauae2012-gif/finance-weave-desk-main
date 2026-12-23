import { test } from "node:test";
import { strict as assert } from "node:assert";
import { amountColumnWidths } from "./amount-column-widths";

const measure = (text: string) => text.length * 8;
test("small amounts retain compact columns with padding", () => {
  assert.deepEqual(amountColumnWidths(["185.00"], ["185.00", "9.25", "194.25"], measure, 18), { unitPrice: 90, totalAmount: 66 });
});
test("large unit prices expand only their own column", () => {
  assert.deepEqual(amountColumnWidths(["123,456,789.00"], ["185.00"], measure, 18), { unitPrice: 130, totalAmount: 66 });
});
test("subtotal, VAT and grand total participate in total column sizing", () => {
  assert.equal(amountColumnWidths(["185.00"], ["185.00", "9,999,999.25", "123,456,789.00"], measure, 18).totalAmount, 130);
});
test("columns shrink back when the current document has smaller figures", () => {
  const large = amountColumnWidths(["123,456,789.00"], ["123,456,789.00"], measure, 18);
  const small = amountColumnWidths(["185.00"], ["194.25"], measure, 18);
  assert.ok(small.unitPrice < large.unitPrice);
  assert.ok(small.totalAmount < large.totalAmount);
});