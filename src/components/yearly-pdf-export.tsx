import { useEffect, useRef, useState } from "react";
import { Download, FileDown, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { deliverFile } from "@/lib/download-file";
import { yearlySummary, type SelectedYear, type ExportClients } from "@/lib/yearly-export";
import type { Settings } from "@/lib/store";

export function YearlyPdfExport({ years, year, onYearChange, records, clients, settings }: {
  years: string[]; year: string; onYearChange: (year: string) => void;
  records: SelectedYear; clients: ExportClients; settings: Settings;
}) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [ready, setReady] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const count = yearlySummary(records).count;
  useEffect(() => {
    generation.current += 1;
    setReady(null);
    setError("");
    setBusy(false);
    return () => { generation.current += 1; };
  }, [records, clients, settings]);

  async function generate() {
    const current = ++generation.current;
    setBusy(true);
    setError("");
    setReady(null);
    setProgress({ done: 0, total: count });
    try {
      const { generateYearlyPdf } = await import("@/lib/yearly-pdf");
      const css = getComputedStyle(document.documentElement);
      const token = (name: string) => css.getPropertyValue(`--yearly-pdf-${name}`).trim();
      const blob = await generateYearlyPdf(year, records, clients, settings, {
        header: token("header"), banner: token("banner"), ink: token("ink"), paper: token("paper"), border: token("border"),
      }, (done, total) => { if (generation.current === current) setProgress({ done, total }); });
      if (generation.current === current) setReady(blob);
    } catch (cause) {
      if (generation.current === current) setError(cause instanceof Error ? cause.message : "PDF export failed. Please try again.");
    } finally {
      if (generation.current === current) setBusy(false);
    }
  }

  return (
    <div className="mb-6 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="report-year" className="text-sm font-medium">Year</label>
        <Select value={year} onValueChange={onYearChange} disabled={busy || !years.length}>
          <SelectTrigger id="report-year" className="w-28" aria-label="Report year"><SelectValue placeholder="No years" /></SelectTrigger>
          <SelectContent>{years.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
        </Select>
        <Button onClick={generate} disabled={busy || !count}>
          {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <FileDown />}
          {busy ? "Preparing PDF…" : "Export Year PDF"}
        </Button>
        {ready && <Button variant="outline" onClick={() => { void deliverFile(ready, `yearly-financial-report-${year}.pdf`).catch(() => setError("Download failed. Please try again.")); }}><Download />Download PDF</Button>}
        <span className="text-sm text-muted-foreground">{count ? `${count} records${year ? ` in ${year}` : ""}` : `No records${year ? ` for ${year}` : " available"}.`}</span>
      </div>
      <div role="status" aria-live="polite" className="text-sm text-muted-foreground">
        {busy && <div className="max-w-sm space-y-2"><span>{progress.done === progress.total ? "Finalizing PDF…" : `Processing ${progress.done} of ${progress.total} records…`}</span><Progress aria-label="Yearly PDF export progress" value={progress.total ? progress.done / progress.total * 100 : 0} /></div>}
        {ready && `PDF ready — ${year}.`}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}