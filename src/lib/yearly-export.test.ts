import { test } from "node:test";
import { strict as assert } from "node:assert";
import { availableYears, filterYear, recordChunks, selectYear, yearlySummary, type YearlyRecords } from "./yearly-export";

const records: YearlyRecords = {
  invoices: [{ id: "I1", no: "INV1", date: "2026-01-01", clientId: "C1", projectName: "Project", lpoNo: "", lpoValue: 0,
    items: [{ description: "Glass", qty: 2, unit: "Pcs", unitPrice: 185 }], taxRate: 5,
    payments: [{ voucherNo: "P1", date: "2025-12-31", mode: "Cash", bank: "", amount: 100 }, { voucherNo: "P2", date: "2026-12-31", mode: "Cash", bank: "", amount: 200 }],
  }],
  expenses: [{ id: "E1", date: "2026-12-31", projectId: "GENERAL", vendor: "Vendor", category: "Other", refNo: "R1", amount: 100, vat: 5 }],
  quotations: [], deliveryNotes: [], purchaseOrders: [],
};

test("year options come from all record and receipt dates, newest first", () => {
  assert.deepEqual(availableYears(records), ["2026", "2025"]);
});
test("selected-year records exclude adjacent years and invalid dates", () => {
  assert.deepEqual(filterYear([{ date: "2025-12-31" }, { date: "2026-01-01" }, { date: "2026-12-31" }, { date: "2027-01-01" }, { date: "invalid" }], "2026"), [{ date: "2026-01-01" }, { date: "2026-12-31" }]);
});
test("receipt year uses payment date, not the related invoice date", () => {
  const selected = selectYear(records, "2025");
  assert.equal(selected.invoices.length, 0);
  assert.equal(selected.receipts.length, 1);
  assert.equal(selected.receipts[0]?.amount, 100);
});
test("yearly summary calculates sales, VAT, expenses and dated receipts independently", () => {
  assert.deepEqual(yearlySummary(selectYear(records, "2026")), { sales: 370, outputVat: 18.5, expenses: 100, inputVat: 5, receipts: 200, netVat: 13.5, count: 3 });
});
test("large exports use batches of at most 50 without skipping or duplicating records", () => {
  const rows = Array.from({ length: 123 }, (_, i) => i);
  const chunks = [...recordChunks(rows)];
  assert.deepEqual(chunks.map((chunk) => chunk.length), [50, 50, 23]);
  assert.deepEqual(chunks.flat(), rows);
  assert.throws(() => [...recordChunks(rows, 0)]);
});
test("years with no records have an empty summary and zero count", () => {
  assert.equal(yearlySummary(selectYear(records, "2024")).count, 0);
});