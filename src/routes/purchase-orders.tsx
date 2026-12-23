import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader } from "@/components/kpi-card";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useStore, money, invoiceTotal, invoicePaymentStatus, type PurchaseOrder, type DeliveryItem } from "@/lib/store";
import { computeLpoSummary, prefillPurchaseOrderFromQuote, type LpoStatus } from "@/lib/lpo-workflow";
import { Plus, Pencil, Trash2, Truck, ClipboardList, Eye, FilePlus2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DocumentDialog, PrintPurchaseOrder } from "@/components/print-docs";
import { InstallmentInvoiceDialog } from "@/components/installment-invoice-dialog";
import { toast } from "sonner";
import { ItemsEditor } from "@/components/delivery-items-editor";

export const Route = createFileRoute("/purchase-orders")({
  head: () => ({ meta: [
    { title: "Purchase Orders | Meridian Fabrications" },
    { name: "description", content: "Record client purchase orders and LPOs linked to delivery notes and invoices." },
    { property: "og:title", content: "Purchase Orders | Meridian Fabrications" },
    { property: "og:description", content: "Record client purchase orders and LPOs linked to delivery notes and invoices." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PurchaseOrders,
});

const lpoStatusStyle: Record<LpoStatus, string> = {
  Open: "bg-muted text-muted-foreground",
  "Partially Invoiced": "bg-primary/15 text-primary",
  "Fully Invoiced": "bg-warning/20 text-warning",
  Settled: "bg-success text-success-foreground",
  "Over-Invoiced": "bg-destructive text-destructive-foreground",
};

function PurchaseOrders() {
  const { purchaseOrders, clients, deliveryNotes, invoices, quotations, settings, deletePurchaseOrder } = useStore();
  const [editing, setEditing] = useState<PurchaseOrder | null | undefined>(undefined);
  const [preview, setPreview] = useState<PurchaseOrder | null>(null);
  const [billingPo, setBillingPo] = useState<PurchaseOrder | null>(null);
  return (
    <div>
      <PageHeader title="Purchase Orders" description="Client purchase orders / LPOs linked to quotations, installment invoices, and delivery notes.">
        <Button onClick={() => setEditing(null)}><Plus className="h-4 w-4" /> New Purchase Order</Button>
      </PageHeader>
      <Card><CardContent className="p-0"><div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground"><tr>
            <th className="px-4 py-3 text-left">PO / LPO No</th>
            <th className="px-4 py-3 text-left">Date</th>
            <th className="px-4 py-3 text-left">Client / Project</th>
            <th className="px-4 py-3 text-right">Total LPO</th>
            <th className="px-4 py-3 text-right">Invoiced</th>
            <th className="px-4 py-3 text-right">Paid</th>
            <th className="px-4 py-3 text-right">Remaining</th>
            <th className="px-4 py-3 text-left">Status</th>
            <th className="px-4 py-3 text-left">Linked</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {purchaseOrders.length === 0 && <tr><td colSpan={10} className="px-4 py-8 text-center text-muted-foreground">No purchase orders yet.</td></tr>}
            {purchaseOrders.map((po) => {
              const c = clients.find((x) => x.id === po.clientId);
              const dns = deliveryNotes.filter((d) => d.purchaseOrderId === po.id || (!d.purchaseOrderId && d.poNo && d.poNo === po.poNo));
              const summary = computeLpoSummary(po, invoices);
              const quoteNo = po.quotationNo || quotations.find((q) => q.id === po.quotationId)?.no;
              return (
                <tr key={po.id} className="hover:bg-muted/30 align-top">
                  <td className="px-4 py-3 font-mono text-xs">
                    <div className="font-medium">{po.poNo}</div>
                    {quoteNo && (
                      <div className="mt-0.5 text-[11px] font-sans text-muted-foreground">
                        Quote: <span className="font-mono">{quoteNo}</span>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{po.date}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{c?.name}</div>
                    <div className="text-xs text-muted-foreground">{po.projectName}</div>
                    {po.projectLocation && <div className="text-[11px] text-muted-foreground">{po.projectLocation}</div>}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap font-medium">{money(summary.lpoValue, settings.currency)}</td>
                  <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-primary">{money(summary.totalInvoiced, settings.currency)}</td>
                  <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-success">{money(summary.totalPaid, settings.currency)}</td>
                  <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                    <div className={`font-semibold ${summary.overInvoiced ? "text-destructive" : summary.remainingLpoBalance > 0 ? "text-warning" : "text-success"}`}>
                      {money(summary.remainingLpoBalance, settings.currency)}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Unbilled: {money(summary.remainingToInvoice, settings.currency)}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Badge className={lpoStatusStyle[summary.status]}>{summary.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs space-y-1">
                    {summary.linkedInvoices.map((i) => {
                      const invStatus = invoicePaymentStatus(i);
                      return (
                        <div key={i.id} className="flex items-center gap-1.5 whitespace-nowrap">
                          <Link to="/invoices" search={{ view: i.id }} className="font-mono text-primary hover:underline">{i.no}</Link>
                          <span className="text-[10px] text-muted-foreground">{money(invoiceTotal(i), settings.currency)}</span>
                          <Badge className={`text-[10px] px-1.5 py-0 ${invStatus === "Paid" ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}`}>
                            {invStatus}
                          </Badge>
                        </div>
                      );
                    })}
                    {dns.map((d) => <div key={d.id}><Link to="/delivery-notes" search={{ view: d.id }} className="text-primary hover:underline font-mono">DN: {d.no}</Link></div>)}
                    {dns.length === 0 && summary.linkedInvoices.length === 0 && <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-4 py-3"><div className="flex justify-end gap-1">
                    <Button size="sm" variant="outline" title="Create partial / installment invoice" onClick={() => setBillingPo(po)}>
                      <FilePlus2 className="h-4 w-4" /> Invoice
                    </Button>
                    <Button size="sm" variant="ghost" title="Preview purchase order" aria-label="Preview purchase order" onClick={() => setPreview(po)}><Eye className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" asChild title="Create delivery note"><Link to="/delivery-notes" search={{ fromPo: po.id }}><Truck className="h-4 w-4" /></Link></Button>
                    <Button size="sm" variant="ghost" title="Edit" onClick={() => setEditing(po)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Delete" className="text-destructive" onClick={() => { deletePurchaseOrder(po.id); toast.success("Purchase order deleted"); }}><Trash2 className="h-4 w-4" /></Button>
                  </div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div></CardContent></Card>
      {editing !== undefined && <PoDialog po={editing} onClose={() => setEditing(undefined)} />}
      {billingPo && <InstallmentInvoiceDialog po={billingPo} onClose={() => setBillingPo(null)} />}
      <DocumentDialog open={!!preview} onClose={() => setPreview(null)}>
        {preview && <PrintPurchaseOrder order={preview} />}
      </DocumentDialog>
    </div>
  );
}

const NO_QUOTE = "__none";

function PoDialog({ po, onClose }: { po: PurchaseOrder | null; onClose: () => void }) {
  const { clients, quotations, savePurchaseOrder, settings } = useStore();
  const [clientId, setClientId] = useState(po?.clientId ?? clients[0]?.id ?? "");
  const [quotationId, setQuotationId] = useState(po?.quotationId ?? "");
  const [poNo, setPoNo] = useState(po?.poNo ?? "");
  const [date, setDate] = useState(po?.date ?? new Date().toISOString().slice(0, 10));
  const [projectName, setProjectName] = useState(po?.projectName ?? "");
  const [projectLocation, setProjectLocation] = useState(po?.projectLocation ?? "");
  const [value, setValue] = useState(po?.value ?? 0);
  const [notes, setNotes] = useState(po?.notes ?? "");
  const [items, setItems] = useState<DeliveryItem[]>(po?.items ?? [{ description: "", qty: 1, unit: "Pcs" }]);
  const [lineItems, setLineItems] = useState(po?.lineItems);
  const [taxRate, setTaxRate] = useState(po?.taxRate ?? settings.vatRate);

  const pickQuotation = (id: string) => {
    if (id === NO_QUOTE) { setQuotationId(""); return; }
    const q = quotations.find((item) => item.id === id);
    if (!q) return;
    const c = clients.find((item) => item.id === q.clientId);
    const draft = prefillPurchaseOrderFromQuote(q, c, { poNo, date });
    setQuotationId(q.id);
    setClientId(draft.clientId);
    setProjectName(draft.projectName);
    setProjectLocation(draft.projectLocation);
    setValue(draft.value);
    setItems(draft.items);
    setLineItems(draft.lineItems);
    setTaxRate(draft.taxRate ?? settings.vatRate);
    if (!notes) setNotes(draft.notes ?? "");
  };

  const save = () => {
    if (!clientId || !poNo.trim()) { toast.error("Client and PO number are required"); return; }
    const linkedQ = quotations.find((q) => q.id === quotationId);
    savePurchaseOrder({
      clientId,
      poNo: poNo.trim(),
      date,
      projectName,
      projectLocation,
      value,
      notes,
      items: items.filter((i) => i.description.trim()),
      lineItems,
      taxRate,
      quotationId: quotationId || undefined,
      quotationNo: linkedQ?.no ?? po?.quotationNo,
      contactPerson: po?.contactPerson,
      trnNo: po?.trnNo,
      prePrintedLetterhead: po?.prePrintedLetterhead,
    }, po?.id);
    toast.success(po ? "Purchase order updated" : "Purchase order saved");
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ClipboardList className="h-5 w-5 text-primary" />{po ? "Edit Purchase Order" : "New Purchase Order"}</DialogTitle>
          <DialogDescription>Record the client's PO / LPO so milestone invoices and delivery notes can reference it.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Link from Quotation (optional)</Label>
            <Select value={quotationId || NO_QUOTE} onValueChange={pickQuotation}>
              <SelectTrigger><SelectValue placeholder="— None —" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_QUOTE}>— None —</SelectItem>
                {quotations.map((q) => (
                  <SelectItem key={q.id} value={q.id}>
                    {q.no} · {q.projectName} ({q.status})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label>Client</Label>
            <Select value={clientId} onValueChange={setClientId}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1.5"><Label>PO / LPO Number</Label><Input value={poNo} onChange={(e) => setPoNo(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>PO Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>PO Value (incl. VAT, {settings.currency})</Label><Input type="number" min={0} step="0.01" value={value} onChange={(e) => setValue(+e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Project Name</Label><Input value={projectName} onChange={(e) => setProjectName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Project Location</Label><Input value={projectLocation} onChange={(e) => setProjectLocation(e.target.value)} /></div>
        </div>
        <ItemsEditor items={items} setItems={setItems} />
        <div className="space-y-1.5"><Label>Notes</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        <DialogFooter><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

