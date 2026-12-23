import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { recordChunks, yearlySummary, type SelectedYear, type ExportClients } from "./yearly-export";
import type { Settings } from "./store";

export interface PdfTheme { header: string; banner: string; ink: string; paper: string; border: string }

export async function generateYearlyPdf(
  year: string, records: SelectedYear, clients: ExportClients, settings: Settings,
  theme: PdfTheme, onProgress: (done: number, total: number) => void,
) {
  const summary = yearlySummary(records);
  if (!summary.count) throw new Error(`No records exist for ${year}.`);
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  pdf.setProperties({ title: `Yearly Financial Report ${year}`, author: settings.companyName });
  const names = new Map(clients.map((client) => [client.id, client.name]));
  const clientName = (id: string) => names.get(id) ?? id;
  const amount = (value: number) => new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  const subtotal = (record: { items: { qty: number; unitPrice: number }[] }) => record.items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
  let done = 0;
  onProgress(done, summary.count);
  const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  pdf.setTextColor(theme.header);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.text(settings.companyName, 148.5, 21, { align: "center", maxWidth: 270 });
  pdf.setFillColor(theme.banner);
  pdf.rect(12, 29, 273, 12, "F");
  pdf.setTextColor(theme.paper);
  pdf.setFontSize(12);
  pdf.text(`YEARLY FINANCIAL REPORT — ${year}`, 148.5, 37, { align: "center" });
  pdf.setTextColor(theme.ink);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(`01 Jan – 31 Dec ${year}  |  Currency: ${settings.currency}  |  ${summary.count} records`, 12, 49);
  const tableStyles = {
    theme: "grid" as const,
    styles: { font: "helvetica", fontSize: 9, cellPadding: 2.5, textColor: theme.ink, lineColor: theme.border, overflow: "linebreak" as const },
    headStyles: { fillColor: theme.header, textColor: theme.paper, fontStyle: "bold" as const },
    margin: { left: 12, right: 12, top: 23, bottom: 16 },
    rowPageBreak: "avoid" as const,
  };
  autoTable(pdf, {
    ...tableStyles, startY: 54, head: [["YEARLY SUMMARY", `AMOUNT (${settings.currency})`]],
    body: [
      ["Invoice sales (excluding VAT)", amount(summary.sales)],
      ["Output VAT", amount(summary.outputVat)],
      ["Invoice total (including VAT)", amount(summary.sales + summary.outputVat)],
      ["Expenses (excluding VAT)", amount(summary.expenses)],
      ["Input VAT", amount(summary.inputVat)],
      ["Expense total (including VAT)", amount(summary.expenses + summary.inputVat)],
      ["Net VAT payable / (refundable)", amount(summary.netVat)],
      ["Receipts dated in selected year", amount(summary.receipts)],
    ], columnStyles: { 0: { cellWidth: 200 }, 1: { halign: "right" } },
  });
  pdf.setFontSize(9);
  pdf.text("Records are selected by their own dates; receipts can relate to invoices from other years.", 12, 156);
  pdf.text("Quotation and client PO values are reference amounts, not additional invoiced sales.", 12, 163);
  await pause();

  async function section<T>(title: string, rows: T[], headers: string[], widths: number[], render: (row: T) => string[], numeric: number[] = []) {
    if (!rows.length) return;
    pdf.addPage();
    let startY = 26;
    let lastPage = -1;
    const columnStyles = Object.fromEntries(widths.map((width, index) => [index, { cellWidth: width, ...(numeric.includes(index) ? { halign: "right" as const } : {}) }]));
    for (const chunk of recordChunks(rows)) {
      autoTable(pdf, {
        ...tableStyles, startY, head: [headers], body: chunk.map(render), columnStyles,
        didDrawPage: () => {
          const page = pdf.getCurrentPageInfo().pageNumber;
          if (page === lastPage) return;
          lastPage = page;
          pdf.setFont("helvetica", "bold");
          pdf.setTextColor(theme.header);
          pdf.setFontSize(12);
          pdf.text(`${title.toUpperCase()} — ${year} (${rows.length})`, 12, 16);
        },
      });
      const table = (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
      startY = table?.finalY ?? 26;
      done += chunk.length;
      onProgress(done, summary.count);
      await pause();
    }
  }

  await section("Invoices", records.invoices, ["Invoice No", "Date", "Client / Project", "Subtotal", "VAT", "Total"], [42, 25, 98, 36, 32, 40], (r) => {
    const base = subtotal(r); const vat = base * r.taxRate / 100;
    return [r.no, r.date, `${clientName(r.clientId)}\n${r.projectName}`, amount(base), amount(vat), amount(base + vat)];
  }, [3, 4, 5]);
  await section("Quotations", records.quotations, ["Quotation No", "Date", "Client / Project", "Status", "VAT", "Total"], [42, 25, 98, 36, 32, 40], (r) => {
    const base = subtotal(r); const vat = base * r.taxRate / 100;
    return [r.no, r.date, `${clientName(r.clientId)}\n${r.projectName}`, r.status, amount(vat), amount(base + vat)];
  }, [4, 5]);
  await section("Delivery Notes", records.deliveryNotes, ["Delivery Note No", "Date", "Client / Project", "Project Location", "PO / LPO No", "Item Count"], [40, 25, 78, 60, 45, 25], (r) => [r.no, r.date, `${clientName(r.clientId)}\n${r.projectName}`, r.projectLocation, r.poNo, String(r.items.length)], [5]);
  await section("Expenses", records.expenses, ["Reference / Date", "Vendor / TRN", "Category / Emirate", "Amount", "VAT", "Total"], [48, 84, 57, 28, 28, 28], (r) => [
    `${r.refNo || r.id}\n${r.date}`, `${r.vendor}${r.trnNo ? `\nTRN: ${r.trnNo}` : ""}`, `${r.category}\n${r.emirate || "—"}`, amount(r.amount), amount(r.vat), amount(r.amount + r.vat),
  ], [3, 4, 5]);
  await section("Client Purchase Orders", records.purchaseOrders, ["PO / LPO No", "Date", "Client / Project", "Project Location", "PO Value"], [48, 25, 100, 60, 40], (r) => [r.poNo, r.date, `${clientName(r.clientId)}\n${r.projectName}`, r.projectLocation, amount(r.value)], [4]);
  await section("Receipts / Statement Transactions", records.receipts, ["Voucher / Date", "Invoice No", "Client", "Payment Mode / Bank", "Received"], [48, 45, 80, 60, 40], (r) => [
    `${r.voucherNo}\n${r.date}`, r.invoiceNo, clientName(r.clientId), `${r.mode}\n${r.bank}`, amount(r.amount),
  ], [4]);

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(theme.ink);
    pdf.text(`${settings.companyName} | ${year} | ${settings.currency}`, 12, 201);
    pdf.text(`Page ${page} of ${pages}`, 285, 201, { align: "right" });
    if (page % 50 === 0) await pause();
  }
  await pause();
  return pdf.output("blob");
}