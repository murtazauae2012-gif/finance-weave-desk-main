import { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useStore,
  money,
  invoiceTotal,
  invoicePaid,
  type LineItem,
  type PurchaseOrder,
} from "@/lib/store";
import {
  buildLinkedInvoiceDraft,
  buildMilestoneLineItem,
  computeLpoSummary,
  computeRemainingPoItems,
  grossToSubtotal,
  invoicePaymentStatus,
  MONEY_EPSILON,
  roundMoney,
  validateInstallmentAmount,
  validateMilestonePlan,
  type InstallmentMode,
} from "@/lib/lpo-workflow";
import { FilePlus2, Plus, Trash2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

interface PlanRow {
  label: string;
  percent: number;
  amount: number;
  date: string;
  dueDate: string;
}

const addDays = (isoDate: string, days: number): string => {
  const dt = new Date(`${isoDate}T00:00:00`);
  if (!Number.isFinite(dt.getTime())) return isoDate;
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
};

export function InstallmentInvoiceDialog({
  po,
  onClose,
  onCreated,
}: {
  po: PurchaseOrder;
  onClose: () => void;
  onCreated?: (count: number) => void;
}) {
  const { clients, invoices, quotations, settings, addInvoice, addInvoicesBatch } = useStore();
  const client = clients.find((c) => c.id === po.clientId);
  const linkedQuote =
    (po.quotationId ? quotations.find((q) => q.id === po.quotationId) : undefined) ??
    (po.quotationNo ? quotations.find((q) => q.no === po.quotationNo) : undefined);
  const originalSourceItems: LineItem[] =
    po.lineItems && po.lineItems.length > 0
      ? po.lineItems
      : linkedQuote?.items && linkedQuote.items.length > 0
        ? linkedQuote.items
        : [];
  const summary = useMemo(() => computeLpoSummary(po, invoices), [po, invoices]);
  const remainingItems = useMemo(() => computeRemainingPoItems(po, invoices), [po, invoices]);

  const taxRate = po.taxRate ?? settings.vatRate;
  const remainingToInvoice = Math.max(0, summary.remainingToInvoice);
  const nextIndex = summary.invoicedCount + 1;
  const today = new Date().toISOString().slice(0, 10);

  const [tab, setTab] = useState<"single" | "plan">("single");
  const [mode, setMode] = useState<InstallmentMode>("percent");
  const [percent, setPercent] = useState<number>(() => {
    if (po.value <= 0) return 0;
    const remPct = roundMoney((remainingToInvoice / po.value) * 100);
    return Math.min(50, remPct > 0 ? remPct : 0);
  });
  const [customAmount, setCustomAmount] = useState<number>(() => roundMoney(remainingToInvoice / 2));
  const [itemDrafts, setItemDrafts] = useState(() =>
    remainingItems.map((item) => ({
      ...item,
      billQty: item.remainingQty,
      billPrice: item.unitPrice,
    })),
  );
  const [label, setLabel] = useState<string>(nextIndex === 1 ? "Advance Payment" : `Installment ${nextIndex}`);
  const [date, setDate] = useState(today);
  const [dueDate, setDueDate] = useState(addDays(today, 14));
  const [notes, setNotes] = useState(po.notes ?? "");
  const [prePrintedLetterhead, setPrePrintedLetterhead] = useState(po.prePrintedLetterhead ?? false);
  const [taxOnTop, setTaxOnTop] = useState(false);

  // Multi-milestone planner state
  const [planBasis, setPlanBasis] = useState<"percent" | "amount">("percent");
  const [planRows, setPlanRows] = useState<PlanRow[]>(() => {
    const half = roundMoney(remainingToInvoice / 2);
    const otherHalf = roundMoney(remainingToInvoice - half);
    const remPct = po.value > 0 ? roundMoney((remainingToInvoice / po.value) * 100) : 0;
    const p1 = roundMoney(remPct / 2);
    const p2 = roundMoney(remPct - p1);
    return [
      { label: `Milestone ${nextIndex}`, percent: p1, amount: half, date: today, dueDate: addDays(today, 14) },
      { label: `Milestone ${nextIndex + 1}`, percent: p2, amount: otherHalf, date: addDays(today, 30), dueDate: addDays(today, 44) },
    ];
  });

  // Single mode calculations
  const percentBase = po.value > 0 ? roundMoney((po.value * percent) / 100) : 0;
  const amountBase = roundMoney(customAmount);
  const itemsSubtotal = roundMoney(
    itemDrafts.reduce((sum, item) => sum + item.billQty * item.billPrice, 0),
  );
  const itemsTax = roundMoney(itemsSubtotal * (taxRate / 100));
  const itemsGross = roundMoney(itemsSubtotal + itemsTax);

  const singleSubtotal =
    mode === "items"
      ? itemsSubtotal
      : taxOnTop
        ? mode === "percent"
          ? percentBase
          : amountBase
        : grossToSubtotal(mode === "percent" ? percentBase : amountBase, taxRate);
  const singleTax =
    mode === "items"
      ? itemsTax
      : taxOnTop
        ? roundMoney(singleSubtotal * (taxRate / 100))
        : roundMoney((mode === "percent" ? percentBase : amountBase) - singleSubtotal);
  const singleGross =
    mode === "items"
      ? itemsGross
      : taxOnTop
        ? roundMoney(singleSubtotal + singleTax)
        : mode === "percent"
          ? percentBase
          : amountBase;

  const overQtyItems =
    mode === "items"
      ? itemDrafts.filter((item) => item.billQty > item.remainingQty + MONEY_EPSILON)
      : [];
  const capCompareAmount = mode !== "items" && taxOnTop ? singleSubtotal : singleGross;
  const singleCheck = validateInstallmentAmount(capCompareAmount, remainingToInvoice);
  const singleCanSave =
    singleCheck.ok &&
    (mode !== "items" ||
      (itemDrafts.some((i) => i.billQty > 0) && overQtyItems.length === 0));

  // Multi-milestone calculations
  const planGrossAmounts = planRows.map((row) =>
    planBasis === "percent"
      ? po.value > 0
        ? roundMoney((po.value * row.percent) / 100)
        : 0
      : roundMoney(row.amount),
  );
  const planCheck = validateMilestonePlan(planGrossAmounts, remainingToInvoice);

  const applyPresetPercentages = (pcts: number[]) => {
    setPlanBasis("percent");
    setPlanRows(
      pcts.map((pct, idx) => {
        const d = addDays(today, idx * 30);
        return {
          label: idx === pcts.length - 1 ? `Milestone ${nextIndex + idx} (Final)` : `Milestone ${nextIndex + idx}`,
          percent: pct,
          amount: po.value > 0 ? roundMoney((po.value * pct) / 100) : 0,
          date: d,
          dueDate: addDays(d, 14),
        };
      }),
    );
  };

  const applySplitEvenly = (count: number) => {
    if (count < 2) return;
    setPlanBasis("amount");
    const base = roundMoney(remainingToInvoice / count);
    const rows: PlanRow[] = [];
    let allocated = 0;
    for (let i = 0; i < count; i += 1) {
      const amt = i === count - 1 ? roundMoney(remainingToInvoice - allocated) : base;
      allocated = roundMoney(allocated + amt);
      const d = addDays(today, i * 30);
      rows.push({
        label: i === count - 1 ? `Milestone ${nextIndex + i} (Final)` : `Milestone ${nextIndex + i}`,
        percent: po.value > 0 ? roundMoney((amt / po.value) * 100) : 0,
        amount: amt,
        date: d,
        dueDate: addDays(d, 14),
      });
    }
    setPlanRows(rows);
  };

  const balanceLastPlanRow = () => {
    if (planRows.length === 0) return;
    const otherTotal = planGrossAmounts
      .slice(0, -1)
      .reduce((sum, a) => sum + a, 0);
    const left = Math.max(0, roundMoney(remainingToInvoice - otherTotal));
    setPlanRows((prev) =>
      prev.map((row, idx) =>
        idx === prev.length - 1
          ? {
              ...row,
              amount: left,
              percent: po.value > 0 ? roundMoney((left / po.value) * 100) : 0,
            }
          : row,
      ),
    );
  };

  const saveSingle = () => {
    if (!singleCanSave) {
      toast.error(
        overQtyItems.length > 0
          ? "One or more item quantities exceed the remaining unbilled LPO quantity."
          : singleCheck.error ?? "Invalid milestone amount.",
      );
      return;
    }

    let items: LineItem[];
    if (mode === "items") {
      items = itemDrafts
        .filter((i) => i.billQty > 0)
        .map((i) => ({
          description: i.description,
          qty: roundMoney(i.billQty),
          unit: i.unit,
          unitPrice: roundMoney(i.billPrice),
        }));
    } else {
      const desc =
        mode === "percent"
          ? `${label || (nextIndex === 1 ? "Advance Payment" : `Installment ${nextIndex}`)} — ${percent}%`
          : `${label || (nextIndex === 1 ? "Advance Payment" : `Installment ${nextIndex}`)} — ${po.poNo}`;
      items = taxOnTop
        ? [{ description: desc, qty: 1, unit: "Milestone", unitPrice: singleSubtotal }]
        : [buildMilestoneLineItem(desc, singleGross, taxRate)];
    }

    const finalLabel =
      label.trim() ||
      (mode === "percent"
        ? nextIndex === 1
          ? `Advance Payment — ${percent}%`
          : `Installment ${nextIndex} — ${percent}%`
        : `Milestone ${nextIndex}`);

    const draft = buildLinkedInvoiceDraft({
      po,
      date,
      dueDate,
      installmentMode: mode,
      installmentLabel: finalLabel,
      installmentIndex: nextIndex,
      installmentPercent: mode === "percent" ? percent : undefined,
      taxOnTop: mode !== "items" && taxOnTop,
      sourceItems: mode !== "items" ? originalSourceItems : undefined,
      items,
      taxRate,
      notes,
      contactPerson: po.contactPerson ?? client?.contact ?? "",
      trnNo: po.trnNo ?? client?.trnNo ?? "",
      prePrintedLetterhead,
    });

    const created = addInvoice(draft);
    toast.success(`Created ${finalLabel}: ${created.no}`);
    onCreated?.(1);
    onClose();
  };

  const savePlan = () => {
    if (!planCheck.ok) {
      toast.error(planCheck.error ?? "Invalid milestone plan.");
      return;
    }
    const drafts = planRows.map((row, idx) => {
      const gross = planGrossAmounts[idx];
      const lbl =
        row.label.trim() ||
        (planBasis === "percent"
          ? `Milestone ${nextIndex + idx} (${row.percent}%)`
          : `Milestone ${nextIndex + idx}`);
      const desc =
        planBasis === "percent"
          ? `${lbl} — ${row.percent}% of ${po.poNo}${po.projectName ? ` (${po.projectName})` : ""}`
          : `${lbl} — Progress billing against ${po.poNo}${po.projectName ? ` (${po.projectName})` : ""}`;
      return buildLinkedInvoiceDraft({
        po,
        date: row.date,
        dueDate: row.dueDate,
        installmentMode: planBasis,
        installmentLabel: lbl,
        installmentIndex: nextIndex + idx,
        installmentPercent: planBasis === "percent" ? row.percent : undefined,
        sourceItems: originalSourceItems,
        items: [buildMilestoneLineItem(desc, gross, taxRate)],
        taxRate,
        notes,
        contactPerson: po.contactPerson ?? client?.contact ?? "",
        trnNo: po.trnNo ?? client?.trnNo ?? "",
        prePrintedLetterhead,
      });
    });

    const created = addInvoicesBatch(drafts);
    toast.success(
      `Created ${created.length} milestone invoices (${created[0]?.no} – ${created[created.length - 1]?.no})`,
    );
    onCreated?.(created.length);
    onClose();
  };

  const remPctOfLpo = po.value > 0 ? roundMoney((remainingToInvoice / po.value) * 100) : 0;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[94vh] overflow-y-auto rounded-xl border-0 p-0 shadow-2xl">
        <DialogHeader className="border-b bg-modal-accent-soft px-6 py-5 pr-14 text-left">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-modal-accent text-modal-accent-foreground">
              <FilePlus2 className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-xl">
                Partial / Installment Invoice — {po.poNo}
              </DialogTitle>
              <DialogDescription className="mt-1">
                {client?.name} · {po.projectName}
                {po.quotationNo ? ` · Quote ${po.quotationNo}` : ""}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5 px-6 py-5">
          {/* LPO balance summary */}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Total LPO</div>
              <div className="mt-1 font-bold tabular-nums">{money(summary.lpoValue, settings.currency)}</div>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Total Invoiced</div>
              <div className="mt-1 font-bold tabular-nums text-primary">{money(summary.totalInvoiced, settings.currency)}</div>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Total Paid</div>
              <div className="mt-1 font-bold tabular-nums text-success">{money(summary.totalPaid, settings.currency)}</div>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Remaining Unbilled</div>
              <div className={`mt-1 font-bold tabular-nums ${summary.overInvoiced ? "text-destructive" : "text-warning"}`}>
                {money(summary.remainingToInvoice, settings.currency)}
              </div>
              {po.value > 0 && (
                <div className="text-[11px] text-muted-foreground">{remPctOfLpo.toFixed(1)}% left</div>
              )}
            </div>
          </div>

          {/* Existing linked invoices */}
          {summary.linkedInvoices.length > 0 && (
            <div className="rounded-lg border">
              <div className="border-b bg-muted/40 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Existing Invoices Against {po.poNo} ({summary.linkedInvoices.length})
              </div>
              <div className="divide-y divide-border text-xs">
                {summary.linkedInvoices.map((inv) => {
                  const status = invoicePaymentStatus(inv);
                  return (
                    <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-medium">{inv.no}</span>
                        {inv.installmentLabel && <span className="text-muted-foreground">· {inv.installmentLabel}</span>}
                        <span className="text-muted-foreground">· {inv.date}</span>
                      </div>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span>Billed: {money(invoiceTotal(inv), settings.currency)}</span>
                        <span className="text-success">Paid: {money(invoicePaid(inv), settings.currency)}</span>
                        <Badge className={status === "Paid" ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}>
                          {status}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {remainingToInvoice <= MONEY_EPSILON ? (
            <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <div>
                <div className="font-semibold">No remaining unbilled LPO balance</div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  This LPO is already {summary.overInvoiced ? "over-invoiced" : "100% invoiced"}. You cannot issue additional installment invoices without increasing the LPO value first.
                </p>
              </div>
            </div>
          ) : (
            <Tabs value={tab} onValueChange={(v) => setTab(v as "single" | "plan")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="single">Single Milestone</TabsTrigger>
                <TabsTrigger value="plan">Multi-Milestone Plan (2+)</TabsTrigger>
              </TabsList>

              <TabsContent value="single" className="space-y-4 pt-4">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["percent", "By Percentage (%)"],
                      ["amount", "By Custom Amount"],
                      ["items", "By Unbilled Items / Qty"],
                    ] as const
                  ).map(([m, text]) => (
                    <Button
                      key={m}
                      type="button"
                      size="sm"
                      variant={mode === m ? "default" : "outline"}
                      onClick={() => setMode(m)}
                    >
                      {text}
                    </Button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Milestone Label</Label>
                    <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={`Milestone ${nextIndex}`} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Invoice Date</Label>
                    <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Due Date</Label>
                    <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                  </div>
                </div>

                {mode === "percent" && (
                  <div className="space-y-3 rounded-lg border p-4">
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="space-y-1.5 w-44">
                        <Label>Percentage of LPO (%)</Label>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          step="0.01"
                          value={percent}
                          onChange={(e) => setPercent(Number(e.target.value) || 0)}
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[25, 30, 40, 50].map((p) => (
                          <Button key={p} type="button" size="sm" variant="outline" onClick={() => setPercent(p)}>
                            {p}%
                          </Button>
                        ))}
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setPercent(remPctOfLpo)}
                        >
                          Remaining ({remPctOfLpo}%)
                        </Button>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Calculated from Total LPO value ({money(po.value, settings.currency)}, incl. {taxRate}% VAT).
                    </p>
                  </div>
                )}

                {mode === "amount" && (
                  <div className="space-y-3 rounded-lg border p-4">
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="space-y-1.5 w-56">
                        <Label>Installment Amount (incl. VAT, {settings.currency})</Label>
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={customAmount}
                          onChange={(e) => setCustomAmount(Number(e.target.value) || 0)}
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setCustomAmount(remainingToInvoice)}
                      >
                        Use Remaining ({money(remainingToInvoice, settings.currency)})
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Subtotal and {taxRate}% VAT are back-calculated so the invoice grand total matches this exact amount.
                    </p>
                  </div>
                )}

                {mode === "items" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">
                        Select remaining unbilled quantities to include on this invoice
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setItemDrafts((prev) => prev.map((i) => ({ ...i, billQty: i.remainingQty })))}
                      >
                        Fill Remaining Qty
                      </Button>
                    </div>
                    <div className="overflow-x-auto rounded-lg border">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/50 text-muted-foreground uppercase">
                          <tr>
                            <th className="px-3 py-2 text-left">Item</th>
                            <th className="px-3 py-2 text-right">LPO Qty</th>
                            <th className="px-3 py-2 text-right">Billed</th>
                            <th className="px-3 py-2 text-right">Remaining</th>
                            <th className="px-3 py-2 text-right w-28">Bill Qty</th>
                            <th className="px-3 py-2 text-right w-32">Unit Price</th>
                            <th className="px-3 py-2 text-right">Line Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {itemDrafts.map((item, idx) => {
                            const over = item.billQty > item.remainingQty + MONEY_EPSILON;
                            return (
                              <tr key={`${item.description}-${idx}`}>
                                <td className="px-3 py-2">
                                  <div className="font-medium">{item.description}</div>
                                  <div className="text-[11px] text-muted-foreground">{item.unit}</div>
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums">{item.orderedQty}</td>
                                <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{item.billedQty}</td>
                                <td className="px-3 py-2 text-right tabular-nums font-medium">{item.remainingQty}</td>
                                <td className="px-3 py-2">
                                  <Input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={item.billQty}
                                    className={`h-8 text-right ${over ? "border-destructive text-destructive" : ""}`}
                                    onChange={(e) => {
                                      const val = Math.max(0, Number(e.target.value) || 0);
                                      setItemDrafts((prev) =>
                                        prev.map((row, i) => (i === idx ? { ...row, billQty: val } : row)),
                                      );
                                    }}
                                  />
                                </td>
                                <td className="px-3 py-2">
                                  <Input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={item.billPrice}
                                    className="h-8 text-right"
                                    onChange={(e) => {
                                      const val = Math.max(0, Number(e.target.value) || 0);
                                      setItemDrafts((prev) =>
                                        prev.map((row, i) => (i === idx ? { ...row, billPrice: val } : row)),
                                      );
                                    }}
                                  />
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums font-medium">
                                  {money(item.billQty * item.billPrice, settings.currency)}
                                </td>
                              </tr>
                            );
                          })}
                          {itemDrafts.length === 0 && (
                            <tr>
                              <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                                No line items recorded on this LPO. Use Percentage or Custom Amount mode instead.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    {overQtyItems.length > 0 && (
                      <p className="text-xs text-destructive flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Quantity exceeds remaining unbilled qty for: {overQtyItems.map((i) => i.description).join(", ")}.
                      </p>
                    )}
                  </div>
                )}

                {(mode === "percent" || mode === "amount") && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <Checkbox
                      checked={taxOnTop}
                      onCheckedChange={(v) => setTaxOnTop(v === true)}
                    />
                    Add {taxRate}% VAT on top of this installment (use when LPO value is before VAT)
                  </label>
                )}

                {/* Summary card */}
                <div className="rounded-lg border bg-muted/40 p-4 text-sm space-y-2">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal (Excl. VAT)</span>
                    <span className="tabular-nums">{money(singleSubtotal, settings.currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">VAT ({taxRate}%)</span>
                    <span className="tabular-nums">{money(singleTax, settings.currency)}</span>
                  </div>
                  <div className="h-px bg-border" />
                  <div className="flex justify-between font-bold text-base text-modal-accent">
                    <span>This Invoice Total</span>
                    <span className="tabular-nums">{money(singleGross, settings.currency)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Remaining LPO Balance After This Invoice</span>
                    <span className={`tabular-nums font-medium ${roundMoney(remainingToInvoice - capCompareAmount) < -MONEY_EPSILON ? "text-destructive" : ""}`}>
                      {money(roundMoney(remainingToInvoice - capCompareAmount), settings.currency)}
                    </span>
                  </div>
                  {!singleCheck.ok && (
                    <div className="flex items-center gap-1.5 pt-1 text-xs text-destructive font-medium">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {singleCheck.error}
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="plan" className="space-y-4 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={planBasis === "percent" ? "default" : "outline"}
                      onClick={() => setPlanBasis("percent")}
                    >
                      By %
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={planBasis === "amount" ? "default" : "outline"}
                      onClick={() => setPlanBasis("amount")}
                    >
                      By Amount
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button type="button" size="sm" variant="outline" onClick={() => applySplitEvenly(2)}>2 Equal</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => applySplitEvenly(3)}>3 Equal</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => applyPresetPercentages([40, 40, 20])}>40/40/20%</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => applyPresetPercentages([30, 30, 40])}>30/30/40%</Button>
                    <Button type="button" size="sm" variant="secondary" onClick={balanceLastPlanRow}>Balance Last</Button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 text-muted-foreground uppercase">
                      <tr>
                        <th className="px-3 py-2 text-left">Label</th>
                        <th className="px-3 py-2 text-right w-28">
                          {planBasis === "percent" ? "% of LPO" : `Amount (${settings.currency})`}
                        </th>
                        <th className="px-3 py-2 text-right w-32">Total (incl. VAT)</th>
                        <th className="px-3 py-2 text-left w-36">Invoice Date</th>
                        <th className="px-3 py-2 text-left w-36">Due Date</th>
                        <th className="px-2 py-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {planRows.map((row, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2">
                            <Input
                              className="h-8"
                              value={row.label}
                              onChange={(e) =>
                                setPlanRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r)),
                                )
                              }
                            />
                          </td>
                          <td className="px-3 py-2">
                            {planBasis === "percent" ? (
                              <Input
                                type="number"
                                min={0}
                                max={100}
                                step="0.01"
                                className="h-8 text-right"
                                value={row.percent}
                                onChange={(e) => {
                                  const p = Number(e.target.value) || 0;
                                  setPlanRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            percent: p,
                                            amount: po.value > 0 ? roundMoney((po.value * p) / 100) : 0,
                                          }
                                        : r,
                                    ),
                                  );
                                }}
                              />
                            ) : (
                              <Input
                                type="number"
                                min={0}
                                step="0.01"
                                className="h-8 text-right"
                                value={row.amount}
                                onChange={(e) => {
                                  const a = Number(e.target.value) || 0;
                                  setPlanRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            amount: a,
                                            percent: po.value > 0 ? roundMoney((a / po.value) * 100) : 0,
                                          }
                                        : r,
                                    ),
                                  );
                                }}
                              />
                            )}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-medium">
                            {money(planGrossAmounts[idx], settings.currency)}
                          </td>
                          <td className="px-3 py-2">
                            <Input
                              type="date"
                              className="h-8"
                              value={row.date}
                              onChange={(e) =>
                                setPlanRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, date: e.target.value } : r)),
                                )
                              }
                            />
                          </td>
                          <td className="px-3 py-2">
                            <Input
                              type="date"
                              className="h-8"
                              value={row.dueDate}
                              onChange={(e) =>
                                setPlanRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, dueDate: e.target.value } : r)),
                                )
                              }
                            />
                          </td>
                          <td className="px-2 py-2">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive"
                              disabled={planRows.length <= 1}
                              onClick={() => setPlanRows((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const lastDate = planRows[planRows.length - 1]?.date ?? today;
                      const nextDate = addDays(lastDate, 30);
                      setPlanRows((prev) => [
                        ...prev,
                        {
                          label: `Milestone ${nextIndex + prev.length}`,
                          percent: 0,
                          amount: 0,
                          date: nextDate,
                          dueDate: addDays(nextDate, 14),
                        },
                      ]);
                    }}
                  >
                    <Plus className="h-4 w-4" /> Add Milestone
                  </Button>
                  <div className="text-sm tabular-nums flex items-center gap-2">
                    {planCheck.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-success" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-destructive" />
                    )}
                    <span>
                      Planned: <strong>{money(planCheck.total, settings.currency)}</strong> /{" "}
                      {money(remainingToInvoice, settings.currency)} remaining
                    </span>
                  </div>
                </div>
                {!planCheck.ok && (
                  <p className="text-xs text-destructive font-medium">{planCheck.error}</p>
                )}
              </TabsContent>
            </Tabs>
          )}

          {remainingToInvoice > MONEY_EPSILON && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Notes / Remarks (optional)</Label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-20 resize-none" />
              </div>
              <div className="flex items-end pb-1">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                  <Checkbox
                    checked={prePrintedLetterhead}
                    onCheckedChange={(v) => setPrePrintedLetterhead(v === true)}
                  />
                  Print on pre-printed company letterhead
                </label>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t bg-muted/40 px-6 py-4">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {remainingToInvoice > MONEY_EPSILON &&
            (tab === "single" ? (
              <Button
                className="bg-modal-accent text-modal-accent-foreground hover:bg-modal-accent/90"
                disabled={!singleCanSave}
                onClick={saveSingle}
              >
                Create Milestone Invoice
              </Button>
            ) : (
              <Button
                className="bg-modal-accent text-modal-accent-foreground hover:bg-modal-accent/90"
                disabled={!planCheck.ok}
                onClick={savePlan}
              >
                Create {planRows.length} Milestone Invoices
              </Button>
            ))}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
