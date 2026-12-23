import { test } from "node:test";
import { strict as assert } from "node:assert";
import { prefillDeliveryNote } from "./delivery-note-prefill";
import type { Client, Invoice, PurchaseOrder } from "./store";

const client: Client = { id: "CL-001", name: "Client", contact: "Ahmed", trnNo: "1234567890123456", address: "Dubai Marina", phone: "", email: "" };
const po: PurchaseOrder = {
  id: "PO-1", clientId: client.id, poNo: "LPO-014", date: "2026-02-10", value: 340000,
  projectName: "Tower 7", projectLocation: "Tower 7 Loading Bay",
  items: [{ description: "Curtain Wall", qty: 850, unit: "Sft" }],
};
test("client purchase order prefills its reference, project location and delivery quantities", () => {
  const draft = prefillDeliveryNote(client, undefined, po);
  assert.equal(draft.purchaseOrderId, "PO-1");
  assert.equal(draft.poNo, "LPO-014");
  assert.equal(draft.poDate, "2026-02-10");
  assert.equal(draft.poValue, 340000);
  assert.equal(draft.projectName, "Tower 7");
  assert.equal(draft.projectLocation, "Tower 7 Loading Bay");
  assert.deepEqual(draft.items, [{ description: "Curtain Wall", qty: 850, unit: "Sft" }]);
  draft.items[0].qty = 1;
  assert.equal(po.items[0].qty, 850);
});
test("invoice generated delivery note preserves document-specific client details and references its invoice", () => {
  const invoice: Invoice = {
    id: "IV-1", no: "INV-0001", clientId: client.id, date: "2026-02-15", contactPerson: "Site Supervisor",
    trnNo: "9876543210987654", projectName: "Tower 7 Facade", lpoNo: "LPO-014", lpoValue: 340000,
    items: [{ description: "Glass Panel", qty: 40, unit: "Pcs", unitPrice: 185 }], taxRate: 5, payments: [],
  };
  const draft = prefillDeliveryNote(client, invoice, po);
  assert.equal(draft.invoiceId, "IV-1");
  assert.equal(draft.purchaseOrderId, "PO-1");
  assert.equal(draft.contactPerson, "Site Supervisor");
  assert.equal(draft.trnNo, "9876543210987654");
  assert.equal(draft.projectName, "Tower 7 Facade");
  assert.equal(draft.projectLocation, "Tower 7 Loading Bay");
  assert.deepEqual(draft.items, [{ description: "Glass Panel", qty: 40, unit: "Pcs" }]);
});