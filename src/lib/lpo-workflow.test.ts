import { test } from "node:test";
import { strict as assert } from "node:assert";
import type { Client, Invoice, PurchaseOrder, Quotation } from "./store";
import {
  BANK_ACCOUNT_NAME,
  buildClientStatement,
  buildLinkedInvoiceDraft,
  buildMilestoneLineItem,
  computeLpoSummary,
  computeRemainingPoItems,
  formatInvoiceBankDetails,
  invoicePaymentStatus,
  prefillPurchaseOrderFromQuote,
  resolveInvoicePrintSummary,
  roundMoney,
  validateInstallmentAmount,
  validateMilestonePlan,
} from "./lpo-workflow.ts";

const client: Client = {
  id: "CL-1",
  name: "Marina Holdings",
  contact: "Sara Ali",
  phone: "+971 50 000 0000",
  email: "sara@marina.ae",
  address: "Dubai Marina, Tower 1",
  trnNo: "100200300400500",
};

const quote: Quotation = {
  id: "QT-10",
  no: "QTN-0010",
  date: "2026-01-10",
  validUntil: "2026-02-10",
  clientId: client.id,
  projectName: "Tower 1 Curtain Wall",
  contactPerson: "Sara Ali",
  trnNo: "100200300400500",
  notes: "40/40/20 milestone schedule",
  items: [
    { description: "Curtain Wall Frame", qty: 100, unit: "Sft", unitPrice: 200 },
    { description: "Installation", qty: 1, unit: "Job", unitPrice: 10000 },
  ],
  taxRate: 5,
  status: "Approved",
};

const makePo = (overrides: Partial<PurchaseOrder> = {}): PurchaseOrder => ({
  id: "PO-10",
  ...prefillPurchaseOrderFromQuote(quote, client, { poNo: "LPO-MAR-010", date: "2026-01-15" }),
  ...overrides,
});

const makeInv = (
  id: string,
  no: string,
  po: PurchaseOrder,
  grossAmount: number,
  date: string,
  payments: Invoice["payments"] = [],
  label = "Milestone",
): Invoice => ({
  id,
  no,
  ...buildLinkedInvoiceDraft({
    po,
    date,
    dueDate: date,
    installmentMode: "amount",
    installmentLabel: label,
    installmentIndex: 1,
    items: [buildMilestoneLineItem(label, grossAmount, po.taxRate ?? 5)],
    taxRate: po.taxRate ?? 5,
  }),
  payments,
});

test("quotation converts to LPO with VAT-inclusive total and decoupled line items", () => {
  const poDraft = prefillPurchaseOrderFromQuote(quote, client, {
    poNo: "LPO-MAR-010",
    date: "2026-01-15",
  });
  assert.equal(poDraft.poNo, "LPO-MAR-010");
  assert.equal(poDraft.date, "2026-01-15");
  assert.equal(poDraft.quotationId, "QT-10");
  assert.equal(poDraft.quotationNo, "QTN-0010");
  assert.equal(poDraft.clientId, client.id);
  assert.equal(poDraft.projectName, quote.projectName);
  assert.equal(poDraft.projectLocation, client.address);
  // (100 * 200 + 10000) * 1.05 = 31500
  assert.equal(poDraft.value, 31500);
  poDraft.lineItems![0].qty = 1;
  poDraft.items[0].qty = 1;
  assert.equal(quote.items[0].qty, 100);
});

test("3-milestone partial invoicing tracks totals, prevents exceeding LPO, and links back to LPO & Quote", () => {
  const po = makePo(); // value = 31500
  const m1 = makeInv("IV-1", "INV-001", po, 12600, "2026-01-20", [], "Milestone 1 (40%)");
  const m2 = makeInv("IV-2", "INV-002", po, 12600, "2026-02-20", [], "Milestone 2 (40%)");
  assert.equal(m1.purchaseOrderId, po.id);
  assert.equal(m1.quotationId, quote.id);
  assert.equal(m1.quotationNo, quote.no);

  const afterTwo = computeLpoSummary(po, [m1, m2]);
  assert.equal(afterTwo.lpoValue, 31500);
  assert.equal(afterTwo.totalInvoiced, 25200);
  assert.equal(afterTwo.totalPaid, 0);
  assert.equal(afterTwo.remainingToInvoice, 6300);
  assert.equal(afterTwo.status, "Partially Invoiced");
  assert.equal(afterTwo.overInvoiced, false);

  // Attempting to bill more than 6300 fails
  assert.equal(validateInstallmentAmount(6300.5, afterTwo.remainingToInvoice).ok, false);
  // Exact remaining 6300 passes
  assert.equal(validateInstallmentAmount(6300, afterTwo.remainingToInvoice).ok, true);

  const m3 = makeInv("IV-3", "INV-003", po, 6300, "2026-03-20", [], "Milestone 3 (20%)");
  const afterThree = computeLpoSummary(po, [m1, m2, m3]);
  assert.equal(afterThree.totalInvoiced, 31500);
  assert.equal(afterThree.remainingToInvoice, 0);
  assert.equal(afterThree.status, "Fully Invoiced");

  // Multi-milestone plan validation
  assert.equal(validateMilestonePlan([10000, 10000, 11500], 31500).ok, true);
  assert.equal(validateMilestonePlan([10000, 10000, 11501], 31500).ok, false);
});

test("remaining unbilled item quantities deduct only item-based invoices", () => {
  const po = makePo();
  const itemInv: Invoice = {
    id: "IV-1",
    no: "INV-001",
    ...buildLinkedInvoiceDraft({
      po,
      date: "2026-01-20",
      dueDate: "2026-02-03",
      installmentMode: "items",
      installmentLabel: "Batch 1",
      installmentIndex: 1,
      items: [{ description: "Curtain Wall Frame", qty: 40, unit: "Sft", unitPrice: 200 }],
      taxRate: 5,
    }),
  };
  const pctInv = makeInv("IV-2", "INV-002", po, 5000, "2026-02-01");
  const rem = computeRemainingPoItems(po, [itemInv, pctInv]);
  assert.equal(rem[0].billedQty, 40);
  assert.equal(rem[0].remainingQty, 60);
  assert.equal(rem[1].billedQty, 0);
  assert.equal(rem[1].remainingQty, 1);
});

test("payment status remains strictly Unpaid until 100% of that invoice is settled", () => {
  const po = makePo();
  const inv0 = makeInv("IV-1", "INV-001", po, 10000, "2026-01-20");
  assert.equal(invoicePaymentStatus(inv0), "Unpaid");

  const inv50 = { ...inv0, payments: [{ voucherNo: "PV-1", date: "2026-01-21", mode: "Cash", bank: "", amount: 5000 }] };
  assert.equal(invoicePaymentStatus(inv50), "Unpaid");

  const inv99 = { ...inv0, payments: [{ voucherNo: "PV-1", date: "2026-01-21", mode: "Cash", bank: "", amount: 9999.9 }] };
  assert.equal(invoicePaymentStatus(inv99), "Unpaid");

  const inv100 = { ...inv0, payments: [{ voucherNo: "PV-1", date: "2026-01-21", mode: "Cash", bank: "", amount: 10000 }] };
  assert.equal(invoicePaymentStatus(inv100), "Paid");

  // Full settlement across all milestones transitions LPO to Settled
  const m1 = makeInv("IV-1", "INV-001", po, 15750, "2026-01-20", [
    { voucherNo: "PV-1", date: "2026-01-25", mode: "Bank Transfer", bank: "ENBD", amount: 15750 },
  ]);
  const m2 = makeInv("IV-2", "INV-002", po, 15750, "2026-02-20", [
    { voucherNo: "PV-2", date: "2026-02-25", mode: "Bank Transfer", bank: "ENBD", amount: 15750 },
  ]);
  const settled = computeLpoSummary(po, [m1, m2]);
  assert.equal(settled.status, "Settled");
  assert.equal(settled.remainingLpoBalance, 0);
  assert.equal(settled.paidInvoiceCount, 2);
  assert.equal(settled.unpaidInvoiceCount, 0);
});

test("statement syncs chronologically, avoids LPO double-counting, and verifies discrepancies", () => {
  const po = makePo(); // 31500
  const m1 = makeInv("IV-1", "INV-001", po, 15750, "2026-01-20", [
    // Same-day payment must sort AFTER invoice!
    { voucherNo: "PV-1", date: "2026-01-20", mode: "Bank Transfer", bank: "ENBD", amount: 10000 },
  ], "Milestone 1 (50%)");
  const m2 = makeInv("IV-2", "INV-002", po, 15750, "2026-02-10", [
    { voucherNo: "PV-2", date: "2026-02-15", mode: "Cheque", bank: "ADCB", amount: 15750 },
  ], "Milestone 2 (50%)");

  const stmt = buildClientStatement(client.id, [po], [m1, m2], [quote]);
  assert.equal(stmt.allChecksPassed, true);
  assert.equal(stmt.totalLpo, 31500);
  assert.equal(stmt.totalBilled, 31500);
  assert.equal(stmt.totalPaid, 25750);
  assert.equal(stmt.balanceDue, 5750);

  // First row is same-day invoice, second is same-day payment
  assert.equal(stmt.rows[0].kind, "invoice");
  assert.equal(stmt.rows[0].lpoAmount, 31500);
  assert.equal(stmt.rows[0].balance, 15750);
  assert.equal(stmt.rows[0].invoiceStatus, "Unpaid");
  assert.equal(stmt.rows[0].quoteRef, "QTN-0010");

  assert.equal(stmt.rows[1].kind, "payment");
  assert.equal(stmt.rows[1].lpoAmount, 0);
  assert.equal(stmt.rows[1].balance, 5750);

  assert.equal(stmt.rows[2].kind, "invoice");
  assert.equal(stmt.rows[2].lpoAmount, 0); // NOT double counted!
  assert.equal(stmt.rows[2].balance, 21500);
  assert.equal(stmt.rows[2].invoiceStatus, "Paid");

  assert.equal(stmt.rows[3].kind, "payment");
  assert.equal(stmt.rows[3].balance, roundMoney(21500 - 15750));

  // Verify discrepancy detection catches over-invoiced LPO and overpayment
  const overInv = makeInv("IV-3", "INV-003", po, 500, "2026-03-01", [
    { voucherNo: "PV-3", date: "2026-03-02", mode: "Cash", bank: "", amount: 900 },
  ]);
  const badStmt = buildClientStatement(client.id, [po], [m1, m2, overInv], [quote]);
  assert.equal(badStmt.allChecksPassed, false);
  assert.equal(badStmt.checks.find((c) => c.id === "lpo-cap")?.ok, false);
  assert.equal(badStmt.checks.find((c) => c.id === "payment-status")?.ok, false);
});

test("resolveInvoicePrintSummary keeps original Quotation/LPO items on milestone invoices and computes balances", () => {
  const po = makePo(); // 31500, 2 original line items
  const m1: Invoice = {
    id: "IV-M1",
    no: "INV-101",
    ...buildLinkedInvoiceDraft({
      po,
      date: "2026-02-01",
      dueDate: "2026-02-15",
      installmentMode: "percent",
      installmentLabel: "Advance / Installment 1 (50%)",
      installmentIndex: 1,
      installmentPercent: 50,
      sourceItems: po.lineItems,
      items: [buildMilestoneLineItem("Advance / Installment 1 (50%) — 50% of LPO-MAR-010", 15750, 5)],
      taxRate: 5,
    }),
    payments: [{ voucherNo: "PV-101", date: "2026-02-05", mode: "Bank Transfer", bank: "ENBD", amount: 10000 }],
  };

  const resolved = resolveInvoicePrintSummary(m1, [po], [quote], [m1]);
  assert.equal(resolved.usingOriginalItems, true);
  assert.equal(resolved.displayItems.length, 2);
  assert.equal(resolved.displayItems[0].description, "Curtain Wall Frame");
  assert.equal(resolved.displayItems[1].description, "Installation");
  assert.equal(resolved.tableSubtotal, 30000);
  assert.equal(resolved.tableVat, 1500);
  assert.equal(resolved.tableTotal, 31500);
  assert.equal(resolved.installmentLabel, "Advance / Installment 1 (50%)");
  assert.equal(resolved.installmentAmount, 15750);
  assert.equal(resolved.invoicePaidToDate, 10000);
  assert.equal(resolved.invoiceRemaining, 5750);
  assert.equal(resolved.lpoValue, 31500);
  assert.equal(resolved.lpoPaidToDate, 10000);
  assert.equal(resolved.lpoRemaining, 21500);
  assert.equal(resolved.sourceRef, "Quotation QTN-0010 / LPO-MAR-010");

  // Even without parent PO or Quotation records, preserved sourceItems remain visible
  const detached = resolveInvoicePrintSummary(m1, [], [], [m1]);
  assert.equal(detached.usingOriginalItems, true);
  assert.equal(detached.displayItems.length, 2);

  // Legacy single-line "ADVANCE PAYMENT — 50% ..." invoice resolves original items from linked Quotation/PO
  const legacyAdv: Invoice = {
    id: "IV-LEG",
    no: "INV-102",
    date: "2026-02-10",
    clientId: client.id,
    projectName: quote.projectName,
    lpoNo: po.poNo,
    lpoValue: po.value,
    quotationId: quote.id,
    items: [{ description: "ADVANCE PAYMENT — 50% of LPO-MAR-010", qty: 1, unit: "Lot", unitPrice: 15000 }],
    taxRate: 5,
    payments: [],
  };
  const legacyRes = resolveInvoicePrintSummary(legacyAdv, [po], [quote], [m1, legacyAdv]);
  assert.equal(legacyRes.usingOriginalItems, true);
  assert.equal(legacyRes.displayItems.length, 2);
  assert.equal(legacyRes.installmentAmount, 15750);
  assert.equal(legacyRes.installmentLabel, "Advance Payment — 50%");

  // Unlinked standalone invoice falls back cleanly to "—" and 0.00
  const standalone: Invoice = {
    id: "IV-STD",
    no: "INV-103",
    date: "2026-02-12",
    clientId: client.id,
    projectName: "Ad-hoc Repair",
    lpoNo: "",
    lpoValue: 0,
    items: [{ description: "Glass Replacement", qty: 2, unit: "Pcs", unitPrice: 500 }],
    taxRate: 5,
    payments: [],
  };
  const standRes = resolveInvoicePrintSummary(standalone, [], [], [standalone]);
  assert.equal(standRes.usingOriginalItems, false);
  assert.equal(standRes.displayItems.length, 1);
  assert.equal(standRes.installmentLabel, "—");
  assert.equal(standRes.installmentAmount, 1050);
  assert.equal(standRes.invoicePaidToDate, 0);
  assert.equal(standRes.invoiceRemaining, 1050);
  assert.equal(standRes.lpoValue, null);
  assert.equal(standRes.lpoRemaining, null);
});

test("50% Advance Payment calculates exact subtotal 1,272.50, 5% VAT 63.63, grand total 1,336.13, and LPO remaining", () => {
  const sampleQuote: Quotation = {
    ...quote,
    id: "QT-SAMPLE",
    no: "QTN-0100",
    items: [{ description: "Aluminum Frame Fabrication", qty: 1, unit: "Lot", unitPrice: 2545 }],
    taxRate: 5,
  };
  const samplePo: PurchaseOrder = {
    id: "PO-SAMPLE",
    ...prefillPurchaseOrderFromQuote(sampleQuote, client, { poNo: "LPO-100", date: "2026-03-01" }),
  };
  assert.equal(samplePo.value, 2672.25);

  const adv: Invoice = {
    id: "IV-ADV",
    no: "INV-201",
    ...buildLinkedInvoiceDraft({
      po: samplePo,
      date: "2026-03-02",
      dueDate: "2026-03-16",
      installmentMode: "percent",
      installmentLabel: "Advance Payment 50%",
      installmentIndex: 1,
      installmentPercent: 50,
      sourceItems: samplePo.lineItems,
      items: [buildMilestoneLineItem("Advance Payment 50%", 1336.13, 5)],
      taxRate: 5,
    }),
  };

  const res = resolveInvoicePrintSummary(adv, [samplePo], [sampleQuote], [adv]);
  assert.equal(res.usingOriginalItems, true);
  assert.equal(res.displayItems[0].unitPrice, 2545);
  assert.deepEqual(res.installmentRow, { label: "Advance Payment — 50%", amount: 1272.5 });
  assert.equal(res.subtotalLabel, "Subtotal:");
  assert.equal(res.installmentSubtotal, 1272.5);
  assert.equal(res.installmentVat, 63.63);
  assert.equal(res.installmentAmount, 1336.13);
  assert.equal(res.lpoRemainingAfterThis, 1336.12);

  // Also test chronological remaining balance across a 2-milestone schedule (50% + 25%)
  const m2: Invoice = {
    id: "IV-M2",
    no: "INV-202",
    ...buildLinkedInvoiceDraft({
      po: samplePo,
      date: "2026-04-02",
      dueDate: "2026-04-16",
      installmentMode: "percent",
      installmentLabel: "Second Installment 25%",
      installmentIndex: 2,
      installmentPercent: 25,
      sourceItems: samplePo.lineItems,
      items: [buildMilestoneLineItem("Second Installment 25%", 668.06, 5)],
      taxRate: 5,
    }),
  };
  const res1 = resolveInvoicePrintSummary(adv, [samplePo], [sampleQuote], [adv, m2]);
  const res2 = resolveInvoicePrintSummary(m2, [samplePo], [sampleQuote], [adv, m2]);
  assert.equal(res1.lpoRemainingAfterThis, 1336.12);
  assert.equal(res2.installmentRow?.label, "Second Installment — 25%");
  assert.equal(res2.subtotalLabel, "Subtotal:");
  assert.equal(res2.lpoRemainingAfterThis, 668.06);

  // Exact photo scenario: LPO 2,772.00 with 50% Advance Payment (+ 5% VAT on top)
  const photoPo: PurchaseOrder = {
    ...samplePo,
    id: "PO-PHOTO",
    poNo: "14785",
    value: 2772,
    lineItems: [
      { description: "Custom Structural Bracket", qty: 1, unit: "Pcs", unitPrice: 1000 },
      { description: "Site Installation Labor", qty: 1, unit: "Job", unitPrice: 1000 },
      { description: "Double Glazed Glass Panel 8+12+8", qty: 1, unit: "Sft", unitPrice: 772 },
    ],
  };
  const photoInv: Invoice = {
    id: "IV-PHOTO",
    no: "INV-0004",
    ...buildLinkedInvoiceDraft({
      po: photoPo,
      date: "2026-12-23",
      dueDate: "2027-01-05",
      installmentMode: "percent",
      installmentLabel: "Advance Payment",
      installmentIndex: 1,
      installmentPercent: 50,
      taxOnTop: true,
      sourceItems: photoPo.lineItems,
      items: [{ description: "Advance Payment — 50%", qty: 1, unit: "Milestone", unitPrice: 1386 }],
      taxRate: 5,
    }),
  };
  const photoRes = resolveInvoicePrintSummary(photoInv, [photoPo], [], [photoInv]);
  assert.equal(photoRes.usingOriginalItems, true);
  assert.deepEqual(photoRes.installmentRow, { label: "Advance Payment — 50%", amount: 1386 });
  assert.equal(photoRes.subtotalLabel, "Subtotal:");
  assert.equal(photoRes.installmentSubtotal, 1386);
  assert.equal(photoRes.installmentVat, 69.3);
  assert.equal(photoRes.installmentAmount, 1455.3);
  assert.equal(photoRes.lpoRemainingAfterThis, 1386);

  // Bank details formatter preserves existing account info and guarantees Iron Peak name
  const legacyBank = "Emirates NBD • A/C: 1023 4455 6677 • IBAN: AE12 0260 0010 2344 5566 778";
  assert.equal(
    formatInvoiceBankDetails(legacyBank),
    `Account Name: ${BANK_ACCOUNT_NAME}\n${legacyBank}`,
  );
  const alreadyNamed = `Account Name: ${BANK_ACCOUNT_NAME} • Emirates NBD`;
  assert.equal(formatInvoiceBankDetails(alreadyNamed), alreadyNamed);
});
