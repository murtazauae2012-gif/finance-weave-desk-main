import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  chunkDocumentRows,
  defaultDocumentLayout,
  moveDocumentColumn,
  parseDocumentLayout,
  visibleDocumentColumns,
} from "./typography-layout";

test("defaults retain the current column order and hide per-row VAT", () => {
  const layout = defaultDocumentLayout();
  assert.equal(layout.fontSize, 14);
  assert.equal(layout.rowDensity, "comfort");
  assert.equal(layout.rowsPerPage, 15);
  assert.deepEqual(layout.columns.map((column) => column.id), ["itemNo", "description", "quantity", "unitPrice", "vatPercent", "totalAmount"]);
  assert.equal(layout.columns.find((column) => column.id === "vatPercent")?.visible, false);
});

test("drag ordering moves a column without changing its visibility", () => {
  const layout = defaultDocumentLayout();
  const moved = moveDocumentColumn(layout.columns, "totalAmount", "description");
  assert.deepEqual(moved.slice(0, 3).map((column) => column.id), ["itemNo", "totalAmount", "description"]);
  assert.equal(moved.find((column) => column.id === "totalAmount")?.visible, true);
});

test("delivery notes and purchase orders exclude price and VAT columns", () => {
  const layout = defaultDocumentLayout();
  layout.columns.push({ id: "custom-batch", label: "Batch", visible: true, custom: true });
  layout.columns = layout.columns.map((column) => ({ ...column, visible: true }));
  assert.deepEqual(visibleDocumentColumns(layout, "deliveryNote").map((column) => column.id), ["itemNo", "description", "quantity", "custom-batch"]);
  assert.deepEqual(visibleDocumentColumns(layout, "purchaseOrder").map((column) => column.id), ["itemNo", "description", "quantity", "custom-batch"]);
});

test("items per page splits rows into bounded pages and numbers every row", () => {
  const pages = chunkDocumentRows([1, 2, 3, 4, 5], 2);
  assert.deepEqual(pages, [[1, 2], [3, 4], [5]]);
  assert.equal(pages.flat().length, 5);
});

test("saved preferences restore valid values and clamp unsafe limits", () => {
  const parsed = parseDocumentLayout(JSON.stringify({
    fontSize: 30,
    rowsPerPage: 0,
    rowDensity: "relaxed",
    columns: [{ id: "custom-note", label: "Site note", visible: true, custom: true }],
  }));
  assert.equal(parsed.fontSize, 20);
  assert.equal(parsed.rowsPerPage, 1);
  assert.equal(parsed.rowDensity, "relaxed");
  assert.equal(parsed.columns[0]?.label, "Site note");
  assert.equal(parsed.columns.some((column) => column.id === "description"), true);
});
