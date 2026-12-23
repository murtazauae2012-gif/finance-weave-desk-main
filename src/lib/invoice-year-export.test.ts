import { test } from "node:test";
import { strict as assert } from "node:assert";
import type { Invoice } from "./store";
import { invoiceYears, invoicesForYear, invoiceYearSummary } from "./invoice-year-export";

const invoice = (id: string, no: string, date: string, unitPrice: number, paid = 0): Invoice => ({
  id, no, date, clientId: "C1", projectName: "Project", lpoNo: "", lpoValue: 0,
  items: [{ description: "Glass", qty: 2, unit: "Pcs", unitPrice }], taxRate: 5,
  payments: paid ? [{ voucherNo: "P1", date, mode: "Cash", bank: "", amount: paid }] : [],
});
const records = [
  invoice("I2", "INV-2", "2026-03-01", 200, 50),
  invoice("I1", "INV-1", "2025-12-31", 100, 105),
  invoice("I3", "INV-3", "2026-01-01", 300),
  invoice("I4", "INV-4", "invalid", 999),
];

test("invoice year choices use valid invoice dates, newest first", () => {
  assert.deepEqual(invoiceYears(records), ["2026", "2025"]);
});
test("year filtering excludes adjacent years and invalid dates and sorts chronologically", () => {
  assert.deepEqual(invoicesForYear(records, "2026").map((item) => item.id), ["I3", "I2"]);
});
test("year summary calculates invoice totals, payments and outstanding amounts", () => {
  assert.deepEqual(invoiceYearSummary(invoicesForYear(records, "2025")), {
    count: 1, subtotal: 200, vat: 10, total: 210, paid: 105, outstanding: 105,
  });
});
test("an empty invoice year has a zero summary", () => {
  assert.deepEqual(invoiceYearSummary(invoicesForYear(records, "2024")), {
    count: 0, subtotal: 0, vat: 0, total: 0, paid: 0, outstanding: 0,
  });
});
