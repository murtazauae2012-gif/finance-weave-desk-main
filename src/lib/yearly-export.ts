import type { Client, DeliveryNote, Expense, Invoice, PurchaseOrder, Quotation } from "./store";

export interface YearlyRecords {
  invoices: Invoice[];
  quotations: Quotation[];
  deliveryNotes: DeliveryNote[];
  expenses: Expense[];
  purchaseOrders: PurchaseOrder[];
}

export function recordYear(date: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) ? date.slice(0, 4) : null;
}

export function availableYears(records: YearlyRecords): string[] {
  const years = new Set<string>();
  for (const group of Object.values(records)) {
    for (const record of group) {
      const year = recordYear(record.date);
      if (year) years.add(year);
    }
  }
  for (const invoice of records.invoices) {
    for (const payment of invoice.payments) {
      const year = recordYear(payment.date);
      if (year) years.add(year);
    }
  }
  return [...years].sort((a, b) => b.localeCompare(a));
}

export function filterYear<T extends { date: string }>(records: T[], year: string): T[] {
  return records.filter((record) => recordYear(record.date) === year);
}

export function selectYear(records: YearlyRecords, year: string) {
  return {
    invoices: filterYear(records.invoices, year),
    quotations: filterYear(records.quotations, year),
    deliveryNotes: filterYear(records.deliveryNotes, year),
    expenses: filterYear(records.expenses, year),
    purchaseOrders: filterYear(records.purchaseOrders, year),
    receipts: records.invoices.flatMap((invoice) => filterYear(invoice.payments, year).map((payment) => ({
      ...payment, invoiceNo: invoice.no, clientId: invoice.clientId,
    }))),
  };
}

export type SelectedYear = ReturnType<typeof selectYear>;

export function yearlySummary(records: SelectedYear) {
  const sales = records.invoices.reduce((sum, invoice) => sum + invoice.items.reduce((s, item) => s + item.qty * item.unitPrice, 0), 0);
  const outputVat = records.invoices.reduce((sum, invoice) => sum + invoice.items.reduce((s, item) => s + item.qty * item.unitPrice, 0) * invoice.taxRate / 100, 0);
  const expenses = records.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const inputVat = records.expenses.reduce((sum, expense) => sum + expense.vat, 0);
  const receipts = records.receipts.reduce((sum, payment) => sum + payment.amount, 0);
  const count = Object.values(records).reduce((sum, group) => sum + group.length, 0);
  return { sales, outputVat, expenses, inputVat, receipts, netVat: outputVat - inputVat, count };
}

export function* recordChunks<T>(records: T[], size = 50): Generator<T[]> {
  if (!Number.isInteger(size) || size < 1) throw new Error("Batch size must be a positive integer.");
  for (let offset = 0; offset < records.length; offset += size) yield records.slice(offset, offset + size);
}

export type ExportClients = Pick<Client, "id" | "name">[];