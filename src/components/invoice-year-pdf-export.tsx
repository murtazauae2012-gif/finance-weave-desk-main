import { useEffect, useRef, useState } from "react";
import { Download, FileDown, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { deliverFile } from "@/lib/download-file";
import { invoiceYearSummary, type InvoiceExportClients } from "@/lib/invoice-year-export";
import type { Invoice, PurchaseOrder, Quotation, Settings } from "@/lib/store";

export function InvoiceYearPdfExport({ year, invoices, clients, settings, purchaseOrders = [], quotations = [], allInvoices }: {
  year: string;
  invoices: Invoice[];
  clients: InvoiceExportClients;
  settings: Settings;
  purchaseOrders?: PurchaseOrder[];
  quotations?: Quotation[];
  allInvoices?: Invoice[];
}) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [ready, setReady] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const summary = invoiceYearSummary(invoices);

  useEffect(() => {
    generation.current += 1;
    setReady(null);
    setError("");
    setBusy(false);
    return () => { generation.current += 1; };
  }, [invoices, clients, settings]);

  async function generate() {
    const current = ++generation.current;
    setBusy(true);
    setError("");
    setReady(null);
    setProgress({ done: 0, total: summary.count });
    try {
      const { generateInvoiceYearPdf } = await import("@/lib/invoice-year-pdf");
      const css = getComputedStyle(document.documentElement);
      const token = (name: string) => css.getPropertyValue(`--yearly-pdf-${name}`).trim();
      const blob = await generateInvoiceYearPdf(
        year,
        invoices,
        clients,
        settings,
        {
          header: token("header"), banner: token("banner"), ink: token("ink"), paper: token("paper"), border: token("border"),
        },
        (done, total) => { if (generation.current === current) setProgress({ done, total }); },
        { purchaseOrders, quotations, allInvoices: allInvoices ?? invoices },
      );
      if (generation.current === current) setReady(blob);
    } catch (cause) {
      if (generation.current === current) setError(cause instanceof Error ? cause.message : "PDF export failed. Please try again.");
    } finally {
      if (generation.current === current) setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" onClick={generate} disabled={busy || !summary.count || !year}>
        {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <FileDown />}
        {busy ? "Preparing Year PDF…" : "Download Year PDF"}
      </Button>
      {ready && <Button onClick={() => { void deliverFile(ready, `invoices-${year}.pdf`).catch(() => setError("Download failed. Please try again.")); }}><Download />Download PDF</Button>}
      <div role="status" aria-live="polite" className="w-full text-sm text-muted-foreground">
        {busy && <div className="max-w-sm space-y-2"><span>{progress.done === progress.total ? "Finalizing PDF…" : `Processing ${progress.done} of ${progress.total} invoices…`}</span><Progress aria-label="Invoice year PDF progress" value={progress.total ? progress.done / progress.total * 100 : 0} /></div>}
        {ready && `${year} PDF ready — ${summary.count} invoices plus year summary.`}
      </div>
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
    </div>
  );
}
