import { useEffect, useRef, useState } from "react";
import { amountColumnWidths } from "@/lib/amount-column-widths";
import { useStore } from "@/lib/store";
import {
  chunkDocumentRows,
  visibleDocumentColumns,
  type DocumentColumn,
  type DocumentTableKind,
} from "@/lib/typography-layout";

const headBg = { background: "#0f766e" };
const totalBg = { background: "#e6f4f2" };
const cellHead = "document-cell-head px-2 py-2 font-bold uppercase tracking-wide text-white";
const cellBody = "document-cell-body px-2 py-1.5 border";

const numberOnly = (value: number) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0);

interface PrintableItem {
  description: string;
  qty: number;
  unit: string;
  unitPrice?: number;
  customValues?: Record<string, string>;
}

export interface DocumentTotals {
  subtotal: number;
  vat: number;
  total: number;
  totalInWords: string;
  subtotalLabel?: string;
}

function useAmountColumns(unitPrices: number[], totals: number[], enabled: boolean, fontSize: number) {
  const ref = useRef<HTMLTableElement>(null);
  const [widths, setWidths] = useState<{ unitPrice: number; totalAmount: number } | null>(null);
  const figures = JSON.stringify([unitPrices.map(numberOnly), totals.map(numberOnly)]);
  useEffect(() => {
    if (!enabled) return;
    const table = ref.current;
    const cell = table?.querySelector("tbody td");
    const header = table?.querySelector("thead th");
    if (!cell || !header) return;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return;
    const bodyStyle = getComputedStyle(cell);
    const headerStyle = getComputedStyle(header);
    const measure = (text: string, bold: boolean) => {
      context.font = `${bold ? "700" : bodyStyle.fontWeight} ${bodyStyle.fontSize} ${bodyStyle.fontFamily}`;
      const bodyWidth = context.measureText(text).width;
      context.font = `${headerStyle.fontWeight} ${headerStyle.fontSize} ${headerStyle.fontFamily}`;
      const headerWidth = context.measureText(text).width + Math.max(0, parseFloat(headerStyle.letterSpacing) || 0) * text.length;
      return Math.max(bodyWidth, headerWidth);
    };
    const [prices, amounts] = JSON.parse(figures) as [string[], string[]];
    const padding = parseFloat(bodyStyle.paddingLeft) + parseFloat(bodyStyle.paddingRight) + 4;
    setWidths(amountColumnWidths(prices, amounts, measure, padding));
  }, [enabled, figures, fontSize]);
  return { ref, widths: enabled ? widths : null };
}

function isRightAligned(column: DocumentColumn) {
  return column.id === "unitPrice" || column.id === "totalAmount";
}

function isCentered(column: DocumentColumn) {
  return column.id === "itemNo" || column.id === "quantity" || column.id === "vatPercent";
}

function columnWidth(column: DocumentColumn, kind: DocumentTableKind, widths: { unitPrice: number; totalAmount: number } | null) {
  const quantityDocument = kind === "deliveryNote" || kind === "purchaseOrder";
  if (column.id === "itemNo") return quantityDocument ? "6%" : "5%";
  if (column.id === "description") return widths ? undefined : quantityDocument ? "70%" : "63%";
  if (column.id === "quantity") return quantityDocument ? "12%" : "8%";
  if (column.id === "unitPrice") return widths ? `${widths.unitPrice}px` : "11%";
  if (column.id === "totalAmount") return widths ? `${widths.totalAmount}px` : "13%";
  if (column.id === "vatPercent") return "9%";
  return "12%";
}

function itemValue(item: PrintableItem, column: DocumentColumn, taxRate: number) {
  if (column.id === "description") return item.description;
  if (column.id === "quantity") return String(item.qty);
  if (column.id === "unitPrice") return numberOnly(item.unitPrice ?? 0);
  if (column.id === "vatPercent") return `${taxRate}%`;
  if (column.id === "totalAmount") return numberOnly(item.qty * (item.unitPrice ?? 0));
  if (column.custom) return item.customValues?.[column.id] || column.defaultValue || "—";
  return "";
}

function InlineTotalRow({
  columns,
  label,
  value,
  words,
  bold = false,
  shaded = false,
}: {
  columns: DocumentColumn[];
  label: string;
  value: number;
  words?: string;
  bold?: boolean;
  shaded?: boolean;
}) {
  const totalIndex = columns.findIndex((column) => column.id === "totalAmount");
  const labelIndex = totalIndex - 1;
  const cells = [];
  if (words) {
    const descriptionIndex = columns.findIndex((column) => column.id === "description" && columns.indexOf(column) < labelIndex);
    const wordsIndex = descriptionIndex >= 0 ? descriptionIndex : 0;
    for (let index = 0; index < wordsIndex; index += 1) {
      cells.push(<td key={`before-${index}`} className="border-0" />);
    }
    const span = Math.max(1, labelIndex - wordsIndex);
    cells.push(
      <td key="words" colSpan={span} className="px-2 py-1.5 text-[0.8em] font-semibold italic text-left whitespace-normal break-words border-0">
        {words}
      </td>,
    );
    for (let index = wordsIndex + span; index < labelIndex; index += 1) {
      cells.push(<td key={`middle-${index}`} className="border-0" />);
    }
  } else {
    for (let index = 0; index < labelIndex; index += 1) cells.push(<td key={`blank-${index}`} className="border-0" />);
  }
  cells.push(
    <td key="label" className={`${cellBody} text-right whitespace-nowrap px-3${bold ? " font-bold uppercase" : " font-semibold"}`}>
      {label}
    </td>,
  );
  cells.push(<td key="value" className={`${cellBody} text-right tabular-nums whitespace-nowrap${bold ? " font-bold" : ""}`}>{numberOnly(value)}</td>);
  for (let index = totalIndex + 1; index < columns.length; index += 1) cells.push(<td key={`after-${index}`} className="border-0" />);
  return <tr style={shaded ? totalBg : undefined} className={shaded ? "avoid-break" : undefined}>{cells}</tr>;
}

/**
 * Locked-alignment Tax Invoice summary block (Subtotal, VAT, GRAND TOTAL).
 * Uses `table-layout: fixed` and CSS variables synced to the main table's TOTAL AMOUNT column
 * so toggling Auto Amount Width only resizes the amount column without shifting or shrinking
 * the label column width or allowing GRAND TOTAL to overlap numeric values.
 */
function InvoiceSummaryTable({
  totals,
  taxRate,
  amountWidth,
  trailingColumns,
}: {
  totals: DocumentTotals;
  taxRate: number;
  amountWidth: string;
  trailingColumns: DocumentColumn[];
}) {
  const labelWidth = "calc(10.5em + 16px)";
  return (
    <table
      className="document-items-table w-full border-collapse table-fixed -mt-px avoid-break"
      style={{
        ["--summary-label-w" as string]: labelWidth,
        ["--summary-amount-w" as string]: amountWidth,
      }}
    >
      <colgroup>
        <col />
        <col style={{ width: "var(--summary-label-w)" }} />
        <col style={{ width: "var(--summary-amount-w)" }} />
        {trailingColumns.map((column) => (
          <col key={column.id} style={{ width: "12%" }} />
        ))}
      </colgroup>
      <tbody>
        <tr>
          <td className="border-0" />
          <td className={`${cellBody} text-right font-semibold whitespace-nowrap px-3`}>
            {totals.subtotalLabel ?? "Subtotal:"}
          </td>
          <td className={`${cellBody} text-right tabular-nums whitespace-nowrap`}>
            {numberOnly(totals.subtotal)}
          </td>
          {trailingColumns.map((column) => (
            <td key={column.id} className="border-0" />
          ))}
        </tr>
        <tr>
          <td className="border-0" />
          <td className={`${cellBody} text-right font-semibold whitespace-nowrap px-3`}>
            {`VAT (${taxRate}%):`}
          </td>
          <td className={`${cellBody} text-right tabular-nums whitespace-nowrap`}>
            {numberOnly(totals.vat)}
          </td>
          {trailingColumns.map((column) => (
            <td key={column.id} className="border-0" />
          ))}
        </tr>
        <tr style={totalBg} className="avoid-break">
          <td className="px-2 py-1.5 text-[0.8em] font-semibold italic text-left whitespace-normal break-words border-0">
            {totals.totalInWords}
          </td>
          <td className={`${cellBody} text-right font-bold uppercase whitespace-nowrap px-3`}>
            Grand Total:
          </td>
          <td className={`${cellBody} text-right tabular-nums font-bold whitespace-nowrap`}>
            {numberOnly(totals.total)}
          </td>
          {trailingColumns.map((column) => (
            <td key={column.id} className="border-0" />
          ))}
        </tr>
      </tbody>
    </table>
  );
}

function StandaloneTotals({ totals, taxRate }: { totals: DocumentTotals; taxRate: number }) {
  return (
    <div className="document-copy ml-auto mt-4 w-full max-w-80 space-y-1 avoid-break">
      <div className="flex justify-between gap-4"><span>{totals.subtotalLabel ?? "Subtotal:"}</span><span className="tabular-nums">{numberOnly(totals.subtotal)}</span></div>
      <div className="flex justify-between gap-4"><span>VAT ({taxRate}%):</span><span className="tabular-nums">{numberOnly(totals.vat)}</span></div>
      <div className="flex justify-between gap-4 border-t pt-1 font-bold"><span>Grand Total:</span><span className="tabular-nums">{numberOnly(totals.total)}</span></div>
      <div className="text-[0.85em] italic">{totals.totalInWords}</div>
    </div>
  );
}

export function DocumentItemsTable({
  items,
  kind,
  taxRate,
  totals,
  installmentRow,
  hideItemPrices = false,
}: {
  items: PrintableItem[];
  kind: DocumentTableKind;
  taxRate: number;
  totals?: DocumentTotals;
  installmentRow?: { label: string; amount: number } | null;
  hideItemPrices?: boolean;
}) {
  const { settings } = useStore();
  const layout = settings.documentLayout;
  const columns = visibleDocumentColumns(layout, kind);
  const quantityDocument = kind === "deliveryNote" || kind === "purchaseOrder";
  const pages = chunkDocumentRows(items, layout.rowsPerPage);
  const { ref, widths } = useAmountColumns(
    hideItemPrices ? [] : items.map((item) => item.unitPrice ?? 0),
    totals
      ? [
          ...(hideItemPrices ? [] : items.map((item) => item.qty * (item.unitPrice ?? 0))),
          ...(installmentRow ? [installmentRow.amount] : []),
          totals.subtotal,
          totals.vat,
          totals.total,
        ]
      : [],
    !quantityDocument && (settings.autoAmountWidth ?? true),
    layout.fontSize,
  );
  const totalIndex = columns.findIndex((column) => column.id === "totalAmount");
  const inlineTotals = !!totals && totalIndex > 0 && (!totals.totalInWords || totalIndex > 1);
  const useLockedInvoiceSummary = kind === "invoice" && inlineTotals;
  const totalColumn = totalIndex >= 0 ? columns[totalIndex] : undefined;
  const summaryAmountWidth = totalColumn ? (columnWidth(totalColumn, kind, widths) ?? "13%") : "13%";
  const trailingColumns = totalIndex >= 0 ? columns.slice(totalIndex + 1) : [];

  return (
    <>
      {pages.map((pageItems, pageIndex) => {
        const startIndex = pageIndex * layout.rowsPerPage;
        const lastPage = pageIndex === pages.length - 1;
        return (
          <div key={pageIndex} className={pageIndex > 0 ? "document-table-continuation" : undefined}>
            <table ref={pageIndex === 0 ? ref : undefined} className={`document-items-table w-full border-collapse${widths ? " table-fixed" : ""}`}>
              <colgroup>
                {columns.map((column) => <col key={column.id} style={{ width: columnWidth(column, kind, widths) }} />)}
                {quantityDocument && <col style={{ width: "12%" }} />}
              </colgroup>
              <thead>
                <tr style={headBg}>
                  {columns.map((column) => (
                    <th key={column.id} className={`${cellHead}${isRightAligned(column) ? " text-right" : isCentered(column) ? " text-center" : " text-left"}`}>{column.label}</th>
                  ))}
                  {quantityDocument && <th className={`${cellHead} text-center`}>Unit</th>}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item, rowIndex) => (
                  <tr key={`${pageIndex}-${rowIndex}`}>
                    {columns.map((column) => {
                      const blankPriceCol =
                        hideItemPrices &&
                        (column.id === "unitPrice" || column.id === "totalAmount" || column.id === "vatPercent");
                      return (
                        <td key={column.id} className={`${cellBody}${isRightAligned(column) ? " text-right tabular-nums" : isCentered(column) ? " text-center tabular-nums" : " text-left whitespace-normal break-words"}`}>
                          {blankPriceCol
                            ? ""
                            : column.id === "itemNo"
                              ? startIndex + rowIndex + 1
                              : itemValue(item, column, taxRate)}
                        </td>
                      );
                    })}
                    {quantityDocument && <td className={`${cellBody} text-center`}>{item.unit}</td>}
                  </tr>
                ))}
                {lastPage && installmentRow && (
                  <tr style={{ background: "#f0f9f8" }} className="avoid-break">
                    {columns.map((column) => (
                      <td
                        key={column.id}
                        className={`${cellBody}${
                          isRightAligned(column)
                            ? " text-right tabular-nums"
                            : isCentered(column)
                              ? " text-center tabular-nums"
                              : " text-left whitespace-normal break-words"
                        } font-semibold`}
                      >
                        {column.id === "description"
                          ? installmentRow.label
                          : column.id === "totalAmount"
                            ? numberOnly(installmentRow.amount)
                            : ""}
                      </td>
                    ))}
                    {quantityDocument && <td className={`${cellBody} text-center`} />}
                  </tr>
                )}
                {lastPage && inlineTotals && !useLockedInvoiceSummary && totals && (
                  <>
                    <InlineTotalRow columns={columns} label={totals.subtotalLabel ?? "Subtotal:"} value={totals.subtotal} />
                    <InlineTotalRow columns={columns} label={`VAT (${taxRate}%):`} value={totals.vat} />
                    <InlineTotalRow columns={columns} label="Grand Total:" value={totals.total} words={totals.totalInWords} bold shaded />
                  </>
                )}
              </tbody>
            </table>
            {lastPage && useLockedInvoiceSummary && totals && (
              <InvoiceSummaryTable
                totals={totals}
                taxRate={taxRate}
                amountWidth={summaryAmountWidth}
                trailingColumns={trailingColumns}
              />
            )}
          </div>
        );
      })}
      {totals && !inlineTotals && <StandaloneTotals totals={totals} taxRate={taxRate} />}
    </>
  );
}
