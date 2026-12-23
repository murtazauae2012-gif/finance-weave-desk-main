import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Link2, Unlink, Eye } from "lucide-react";
import { useStore, type Invoice } from "@/lib/store";
import { toast } from "sonner";

export function InvoiceDeliveryLinks({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { deliveryNotes, saveDeliveryNote } = useStore();
  const [selected, setSelected] = useState("");
  const linked = deliveryNotes.filter((d) => d.invoiceId === invoice.id);
  const available = deliveryNotes.filter((d) => d.clientId === invoice.clientId && !d.invoiceId);
  const attach = () => {
    const note = available.find((d) => d.id === selected);
    if (!note) return;
    const { id, no, ...details } = note;
    saveDeliveryNote({ ...details, invoiceId: invoice.id }, id);
    setSelected("");
    toast.success("Delivery note attached");
  };
  return <Dialog open onOpenChange={(o) => !o && onClose()}>
    <DialogContent>
      <DialogHeader><DialogTitle>Delivery Notes · {invoice.no}</DialogTitle>
        <DialogDescription>{invoice.projectName} · PO / LPO: {invoice.lpoNo || "—"}</DialogDescription></DialogHeader>
      <div className="space-y-2">
        {linked.length === 0 && <p className="text-sm text-muted-foreground">No delivery notes attached.</p>}
        {linked.map((d) => <div key={d.id} className="flex items-center justify-between gap-2 border-b py-2">
          <span className="font-mono text-sm">{d.no}</span><div className="flex gap-1">
            <Button size="icon" variant="ghost" title="View delivery note" asChild><Link to="/delivery-notes" search={{ view: d.id }}><Eye className="h-4 w-4" /></Link></Button>
            <Button size="icon" variant="ghost" title="Detach delivery note" onClick={() => {
              const { id, no, invoiceId, ...details } = d;
              saveDeliveryNote({ ...details, invoiceId: undefined }, id);
              toast.success("Delivery note detached");
            }}><Unlink className="h-4 w-4" /></Button>
          </div>
        </div>)}
      </div>
      <div className="flex gap-2">
        <Select value={selected} onValueChange={setSelected}><SelectTrigger aria-label="Delivery note to attach"><SelectValue placeholder="Select existing delivery note" /></SelectTrigger>
          <SelectContent>{available.map((d) => <SelectItem key={d.id} value={d.id}>{d.no} · {d.projectName}</SelectItem>)}</SelectContent></Select>
        <Button variant="outline" disabled={!selected} onClick={attach}><Link2 className="h-4 w-4" />Attach</Button>
      </div>
      <Button asChild><Link to="/delivery-notes" search={{ fromInvoice: invoice.id }}><Plus className="h-4 w-4" />New Delivery Note</Link></Button>
    </DialogContent>
  </Dialog>;
}