export const DOCUMENT_LAYOUT_STORAGE_KEY = "finance-weave.document-layout.v1";

export type DocumentRowDensity = "compact" | "comfort" | "relaxed";
export type DocumentTableKind = "invoice" | "quotation" | "deliveryNote" | "purchaseOrder";

export interface DocumentColumn {
  id: string;
  label: string;
  visible: boolean;
  custom?: boolean;
  defaultValue?: string;
}

export interface DocumentLayoutSettings {
  fontSize: number;
  columns: DocumentColumn[];
  rowDensity: DocumentRowDensity;
  rowsPerPage: number;
}

export const STANDARD_COLUMN_NAMES: Record<string, string> = {
  itemNo: "Item No.",
  description: "Description",
  quantity: "Quantity",
  unitPrice: "Unit Price",
  vatPercent: "VAT %",
  totalAmount: "Total Amount",
};

export function defaultDocumentLayout(): DocumentLayoutSettings {
  return {
    fontSize: 14,
    rowDensity: "comfort",
    rowsPerPage: 15,
    columns: [
      { id: "itemNo", label: "#", visible: true },
      { id: "description", label: "Description & Specifications", visible: true },
      { id: "quantity", label: "Qty", visible: true },
      { id: "unitPrice", label: "Unit Price", visible: true },
      { id: "vatPercent", label: "VAT %", visible: false },
      { id: "totalAmount", label: "Total Amount", visible: true },
    ],
  };
}

export function clampDocumentFontSize(value: number): number {
  if (!Number.isFinite(value)) return 14;
  return Math.min(20, Math.max(10, Math.round(value)));
}

export function clampRowsPerPage(value: number): number {
  if (!Number.isFinite(value)) return 15;
  return Math.min(100, Math.max(1, Math.round(value)));
}

export function moveDocumentColumn(columns: DocumentColumn[], draggedId: string, targetId: string): DocumentColumn[] {
  if (draggedId === targetId) return columns;
  const from = columns.findIndex((column) => column.id === draggedId);
  const to = columns.findIndex((column) => column.id === targetId);
  if (from < 0 || to < 0) return columns;
  const next = [...columns];
  const [moved] = next.splice(from, 1);
  if (!moved) return columns;
  next.splice(to, 0, moved);
  return next;
}

/** Delivery documents never expose prices, VAT or PO-value fields in their item grid. */
export function visibleDocumentColumns(settings: DocumentLayoutSettings, kind: DocumentTableKind): DocumentColumn[] {
  const quantityOnly = kind === "deliveryNote" || kind === "purchaseOrder";
  return settings.columns.filter((column) => column.visible && (!quantityOnly || !["unitPrice", "vatPercent", "totalAmount"].includes(column.id)));
}

/** Returns at least one page so an empty document retains its table header. */
export function chunkDocumentRows<T>(rows: T[], rowsPerPage: number): T[][] {
  const size = clampRowsPerPage(rowsPerPage);
  if (!rows.length) return [[]];
  const pages: T[][] = [];
  for (let start = 0; start < rows.length; start += size) pages.push(rows.slice(start, start + size));
  return pages;
}

export function parseDocumentLayout(value: string | null): DocumentLayoutSettings {
  const fallback = defaultDocumentLayout();
  if (!value) return fallback;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return fallback;
    const record = parsed as Record<string, unknown>;
    const fontSize = clampDocumentFontSize(typeof record["fontSize"] === "number" ? record["fontSize"] : fallback.fontSize);
    const rowsPerPage = clampRowsPerPage(typeof record["rowsPerPage"] === "number" ? record["rowsPerPage"] : fallback.rowsPerPage);
    const density = record["rowDensity"];
    const rowDensity: DocumentRowDensity = density === "compact" || density === "relaxed" ? density : "comfort";
    const rawColumns = Array.isArray(record["columns"]) ? record["columns"] : [];
    const columns: DocumentColumn[] = [];
    for (const raw of rawColumns) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      const id = item["id"];
      if (typeof id !== "string" || columns.some((column) => column.id === id)) continue;
      const standard = fallback.columns.find((column) => column.id === id);
      const custom = item["custom"] === true && id.startsWith("custom-");
      if (!standard && !custom) continue;
      const customLabel = typeof item["label"] === "string" ? item["label"].trim().slice(0, 60) : "";
      columns.push({
        id,
        label: standard?.label ?? (customLabel || "Custom Column"),
        visible: typeof item["visible"] === "boolean" ? item["visible"] : true,
        ...(custom ? { custom: true, defaultValue: typeof item["defaultValue"] === "string" ? item["defaultValue"].slice(0, 200) : "" } : {}),
      });
    }
    for (const column of fallback.columns) {
      if (!columns.some((saved) => saved.id === column.id)) columns.push({ ...column });
    }
    return { fontSize, columns, rowDensity, rowsPerPage };
  } catch {
    return fallback;
  }
}
