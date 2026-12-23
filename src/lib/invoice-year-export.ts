import { invoiceOutstanding, invoicePaid, invoiceSubtotal, invoiceTax, invoiceTotal, type Client, type Invoice } from "./store";
import { filterYear, recordChunks, recordYear } from "./yearly-export";

export function invoiceYears(invoices: Invoice[]): string[] {
  return [...new Set(invoices.map((invoice) => recordYear(invoice.date)).filter((year): year is string => !!year))]
    .sort((a, b) => b.localeCompare(a));
}

export function invoicesForYear(invoices: Invoice[], year: string): Invoice[] {
  return filterYear(invoices, year).sort((a, b) => a.date.localeCompare(b.date) || a.no.localeCompare(b.no));
}

export function invoiceYearSummary(invoices: Invoice[]) {
  return {
    count: invoices.length,
    subtotal: invoices.reduce((sum, invoice) => sum + invoiceSubtotal(invoice), 0),
    vat: invoices.reduce((sum, invoice) => sum + invoiceTax(invoice), 0),
    total: invoices.reduce((sum, invoice) => sum + invoiceTotal(invoice), 0),
    paid: invoices.reduce((sum, invoice) => sum + invoicePaid(invoice), 0),
    outstanding: invoices.reduce((sum, invoice) => sum + invoiceOutstanding(invoice), 0),
  };
}

export type InvoiceExportClients = Pick<Client, "id" | "name" | "contact" | "trnNo">[];
export { recordChunks };
