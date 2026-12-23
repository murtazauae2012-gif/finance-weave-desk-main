import type { Client, DeliveryNote, Invoice, PurchaseOrder } from "./store";

/** Copy source details, never retain a mutable source items array. */
export function prefillDeliveryNote(client: Client | undefined, invoice?: Invoice, po?: PurchaseOrder): Omit<DeliveryNote, "id" | "no" | "date"> {
  return {
    clientId: invoice?.clientId ?? po?.clientId ?? client?.id ?? "",
    contactPerson: invoice?.contactPerson ?? client?.contact ?? "",
    trnNo: invoice?.trnNo ?? client?.trnNo ?? "",
    projectName: invoice?.projectName ?? po?.projectName ?? "",
    projectLocation: po?.projectLocation ?? client?.address ?? "",
    poNo: po?.poNo ?? invoice?.lpoNo ?? "",
    poDate: po?.date ?? "",
    poValue: po?.value ?? invoice?.lpoValue ?? 0,
    ...(po ? { purchaseOrderId: po.id } : {}),
    ...(invoice ? { invoiceId: invoice.id } : {}),
    items: (invoice?.items ?? po?.items ?? [{ description: "", qty: 1, unit: "Pcs" }])
      .map(({ description, qty, unit }) => ({ description, qty, unit })),
  };
}