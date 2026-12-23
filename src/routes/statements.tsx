import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/kpi-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useStore, money } from "@/lib/store";
import { buildClientStatement } from "@/lib/lpo-workflow";
import { DocumentDialog, PrintStatement } from "@/components/print-docs";
import { Printer, CheckCircle2, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/statements")({
  head: () => ({ meta: [
    { title: "Statements | Meridian Fabrications" },
    { name: "description", content: "Review customer balances and print project account statements." },
    { property: "og:title", content: "Statements | Meridian Fabrications" },
    { property: "og:description", content: "Review customer balances and print project account statements." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Statements,
});

function Statements() {
  const { clients, invoices, purchaseOrders, quotations, settings } = useStore();
  const [clientId, setClientId] = useState(clients[0]?.id ?? "");
  const [printOpen, setPrintOpen] = useState(false);
  const client = clients.find((c) => c.id === clientId);

  const statement = useMemo(
    () => buildClientStatement(clientId, purchaseOrders, invoices, quotations),
    [clientId, purchaseOrders, invoices, quotations],
  );
  const { rows, totalLpo, totalBilled, totalPaid, balanceDue, checks, allChecksPassed } = statement;

  return (
    <div>
      <PageHeader title="Statement of Account" description="Real-time customer running ledger.">
        <div className="flex gap-2">
          <Select value={clientId} onValueChange={setClientId}>
            <SelectTrigger className="w-72"><SelectValue /></SelectTrigger>
            <SelectContent>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
          <Button variant="outline" onClick={() => setPrintOpen(true)} disabled={!client}>
            <Printer className="h-4 w-4" /> Print / PDF
          </Button>
        </div>
      </PageHeader>

      {client && (
        <>
          <Card className="mb-4">
            <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs uppercase text-muted-foreground">Customer</div>
                <div className="text-lg font-bold">{client.name}</div>
                <div className="text-xs text-muted-foreground">{client.address}</div>
              </div>
              <div className="flex flex-wrap gap-6 text-sm">
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">Total LPO</div>
                  <div className="font-bold tabular-nums">{money(totalLpo, settings.currency)}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">Total Billed</div>
                  <div className="font-bold text-primary tabular-nums">{money(totalBilled, settings.currency)}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">Total Received</div>
                  <div className="font-bold text-success tabular-nums">{money(totalPaid, settings.currency)}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">Balance Due</div>
                  <div className="font-bold text-warning tabular-nums">{money(balanceDue, settings.currency)}</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="mb-4">
            <CardHeader className="py-3 px-5">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">Statement Verification Checks</CardTitle>
                <Badge className={allChecksPassed ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}>
                  {allChecksPassed ? "All Checks Passed" : "Review Required"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="px-5 pb-4 pt-0 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {checks.map((check) => (
                <div
                  key={check.id}
                  className={`flex items-start gap-2 rounded-md border p-2.5 text-xs ${
                    check.ok ? "border-success/30 bg-success/5" : "border-destructive/30 bg-destructive/5"
                  }`}
                >
                  {check.ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground">{check.label}</div>
                    <div className="text-muted-foreground mt-0.5">{check.detail}</div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-3 py-3 text-left">Doc Date</th>
                      <th className="px-3 py-3 text-left">Project</th>
                      <th className="px-3 py-3 text-left">Invoice Ref</th>
                      <th className="px-3 py-3 text-left">LPO / Quote</th>
                      <th className="px-3 py-3 text-right">LPO Value</th>
                      <th className="px-3 py-3 text-right">Invoice Billed</th>
                      <th className="px-3 py-3 text-right">Partial Paid</th>
                      <th className="px-3 py-3 text-right">Running Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.map((r, i) => (
                      <tr key={i} className="hover:bg-muted/30">
                        <td className="px-3 py-2 whitespace-nowrap">{r.date}</td>
                        <td className="px-3 py-2">
                          <div>{r.project}</div>
                          {r.installmentLabel && <div className="text-[11px] text-muted-foreground">{r.installmentLabel}</div>}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">
                          <div className="flex items-center gap-1.5">
                            <span>{r.invoiceRef}</span>
                            {r.kind === "invoice" && r.invoiceStatus && (
                              <Badge className={`font-sans text-[10px] px-1.5 py-0 ${r.invoiceStatus === "Paid" ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}`}>
                                {r.invoiceStatus}
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">
                          <div>{r.lpoNo || "—"}</div>
                          {r.quoteRef !== "—" && <div className="text-[10px] text-muted-foreground">QT: {r.quoteRef}</div>}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{r.lpoAmount ? money(r.lpoAmount, settings.currency) : "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{r.billed ? money(r.billed, settings.currency) : "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-success">{r.paid ? money(r.paid, settings.currency) : "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums font-semibold">{money(r.balance, settings.currency)}</td>
                      </tr>
                    ))}
                    {rows.length === 0 && (
                      <tr><td colSpan={8} className="text-center p-10 text-muted-foreground">No transactions</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <DocumentDialog open={printOpen} onClose={() => setPrintOpen(false)}>
        {client && <PrintStatement client={client} />}
      </DocumentDialog>
    </div>
  );
}