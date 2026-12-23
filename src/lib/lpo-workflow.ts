import type { Client, DeliveryItem, Invoice, LineItem, PurchaseOrder, Quotation } from "./store";

export const MONEY_EPSILON = 0.01;

export type InvoicePaymentStatus = "Paid" | "Unpaid";
export type LpoStatus = "Open" | "Partially Invoiced" | "Fully Invoiced" | "Settled" | "Over-Invoiced";
export type InstallmentMode = "percent" | "amount" | "items";

export const roundMoney = (value: number): number =>
  Math.round(((Number.isFinite(value) ? value : 0) + Number.EPSILON) * 100) / 100;

const invSubtotal = (inv: Invoice): number =>
  inv.items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
const invTax = (inv: Invoice): number => invSubtotal(inv) * (inv.taxRate / 100);
const invTotal = (inv: Invoice): number => invSubtotal(inv) + invTax(inv);
const invPaid = (inv: Invoice): number => inv.payments.reduce((sum, p) => sum + p.amount, 0);
const invOutstanding = (inv: Invoice): number => roundMoney(invTotal(inv) - invPaid(inv));

const qtSubtotal = (q: Quotation): number =>
  q.items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
const qtTotal = (q: Quotation): number => roundMoney(qtSubtotal(q) * (1 + q.taxRate / 100));

const normalizeKey = (value: string | undefined | null): string => (value ?? "").trim().toLowerCase();

/**
 * Payment status rule: an invoice MUST stay "Unpaid" until 100% of that invoice is paid.
 */
export function invoicePaymentStatus(inv: Invoice): InvoicePaymentStatus {
  const total = roundMoney(invTotal(inv));
  const paid = roundMoney(invPaid(inv));
  if (total <= 0) return "Unpaid";
  return paid + MONEY_EPSILON >= total ? "Paid" : "Unpaid";
}

/**
 * Copy quotation details into a new client Purchase Order / LPO draft without
 * mutating the source quotation or sharing item array references.
 */
export function prefillPurchaseOrderFromQuote(
  quote: Quotation,
  client?: Client,
  overrides?: { poNo?: string; date?: string; value?: number; projectLocation?: string },
): Omit<PurchaseOrder, "id"> {
  const lineItems: LineItem[] = quote.items.map(({ description, qty, unit, unitPrice }) => ({
    description,
    qty,
    unit,
    unitPrice,
  }));
  const items: DeliveryItem[] = quote.items.map(({ description, qty, unit }) => ({
    description,
    qty,
    unit,
  }));
  return {
    poNo: overrides?.poNo?.trim() ?? "",
    date: overrides?.date ?? new Date().toISOString().slice(0, 10),
    clientId: quote.clientId,
    projectName: quote.projectName,
    projectLocation: overrides?.projectLocation ?? client?.address ?? "",
    value: roundMoney(overrides?.value ?? qtTotal(quote)),
    notes: quote.notes,
    items,
    lineItems,
    quotationId: quote.id,
    quotationNo: quote.no,
    taxRate: quote.taxRate,
    contactPerson: quote.contactPerson ?? client?.contact ?? "",
    trnNo: quote.trnNo ?? client?.trnNo ?? "",
    prePrintedLetterhead: quote.prePrintedLetterhead ?? false,
  };
}

/**
 * Resolve the parent PurchaseOrder for an invoice using purchaseOrderId first,
 * then falling back to matching clientId + trimmed poNo.
 */
export function resolvePurchaseOrderForInvoice(
  invoice: Invoice,
  purchaseOrders: PurchaseOrder[],
): PurchaseOrder | undefined {
  if (invoice.purchaseOrderId) {
    const byId = purchaseOrders.find((po) => po.id === invoice.purchaseOrderId);
    if (byId) return byId;
  }
  const key = normalizeKey(invoice.lpoNo);
  if (!key) return undefined;
  return purchaseOrders.find(
    (po) => po.clientId === invoice.clientId && normalizeKey(po.poNo) === key,
  );
}

/**
 * Return all invoices belonging to a given PurchaseOrder, ordered chronologically.
 */
export function invoicesForPurchaseOrder(
  po: PurchaseOrder,
  invoices: Invoice[],
): Invoice[] {
  const poKey = normalizeKey(po.poNo);
  return invoices
    .filter((inv) => {
      if (inv.purchaseOrderId) return inv.purchaseOrderId === po.id;
      return !!poKey && inv.clientId === po.clientId && normalizeKey(inv.lpoNo) === poKey;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.no.localeCompare(b.no));
}

export interface LpoSummary {
  poId: string;
  poNo: string;
  clientId: string;
  projectName: string;
  date: string;
  quotationId?: string;
  quotationNo?: string;
  lpoValue: number;
  invoicedCount: number;
  totalInvoiced: number;
  totalPaid: number;
  /** Remaining unbilled LPO balance (lpoValue - totalInvoiced). Negative means over-invoiced. */
  remainingToInvoice: number;
  /** Outstanding balance on issued invoices (totalInvoiced - totalPaid). */
  remainingUnpaid: number;
  /** Remaining LPO balance against cash received (lpoValue - totalPaid). */
  remainingLpoBalance: number;
  overInvoiced: boolean;
  paidInvoiceCount: number;
  unpaidInvoiceCount: number;
  status: LpoStatus;
  linkedInvoices: Invoice[];
}

export function computeLpoSummary(
  po: PurchaseOrder,
  invoices: Invoice[],
  options?: { excludeInvoiceId?: string },
): LpoSummary {
  const linkedInvoices = invoicesForPurchaseOrder(po, invoices).filter(
    (inv) => !options?.excludeInvoiceId || inv.id !== options.excludeInvoiceId,
  );
  const lpoValue = roundMoney(po.value);
  const totalInvoiced = roundMoney(linkedInvoices.reduce((sum, inv) => sum + invTotal(inv), 0));
  const totalPaid = roundMoney(linkedInvoices.reduce((sum, inv) => sum + invPaid(inv), 0));
  const remainingToInvoice = roundMoney(lpoValue - totalInvoiced);
  const remainingUnpaid = roundMoney(totalInvoiced - totalPaid);
  const remainingLpoBalance = roundMoney(lpoValue - totalPaid);
  const overInvoiced = totalInvoiced > lpoValue + MONEY_EPSILON;

  let paidInvoiceCount = 0;
  let unpaidInvoiceCount = 0;
  for (const inv of linkedInvoices) {
    if (invoicePaymentStatus(inv) === "Paid") paidInvoiceCount += 1;
    else unpaidInvoiceCount += 1;
  }

  let status: LpoStatus = "Open";
  if (overInvoiced) {
    status = "Over-Invoiced";
  } else if (lpoValue > 0 && totalInvoiced >= lpoValue - MONEY_EPSILON && totalPaid >= lpoValue - MONEY_EPSILON) {
    status = "Settled";
  } else if (lpoValue > 0 && totalInvoiced >= lpoValue - MONEY_EPSILON) {
    status = "Fully Invoiced";
  } else if (totalInvoiced > MONEY_EPSILON) {
    status = "Partially Invoiced";
  }

  return {
    poId: po.id,
    poNo: po.poNo,
    clientId: po.clientId,
    projectName: po.projectName,
    date: po.date,
    quotationId: po.quotationId,
    quotationNo: po.quotationNo,
    lpoValue,
    invoicedCount: linkedInvoices.length,
    totalInvoiced,
    totalPaid,
    remainingToInvoice,
    remainingUnpaid,
    remainingLpoBalance,
    overInvoiced,
    paidInvoiceCount,
    unpaidInvoiceCount,
    status,
    linkedInvoices,
  };
}

/**
 * Given a VAT-inclusive target amount and tax rate, return the subtotal (ex-VAT)
 * so that subtotal * (1 + taxRate / 100) equals the gross milestone amount to the cent.
 */
export function grossToSubtotal(grossAmount: number, taxRate: number): number {
  const rate = Number.isFinite(taxRate) ? taxRate : 0;
  return roundMoney(grossAmount / (1 + rate / 100));
}

export function buildMilestoneLineItem(
  description: string,
  grossAmount: number,
  taxRate: number,
): LineItem {
  return {
    description,
    qty: 1,
    unit: "Milestone",
    unitPrice: grossToSubtotal(grossAmount, taxRate),
  };
}

export interface RemainingPoItem {
  description: string;
  unit: string;
  unitPrice: number;
  orderedQty: number;
  billedQty: number;
  remainingQty: number;
}

/**
 * Compute unbilled quantities for each line item on a Purchase Order by subtracting
 * quantities already billed on linked non-milestone invoices.
 */
export function computeRemainingPoItems(
  po: PurchaseOrder,
  invoices: Invoice[],
  excludeInvoiceId?: string,
): RemainingPoItem[] {
  const linked = invoicesForPurchaseOrder(po, invoices).filter(
    (inv) => !excludeInvoiceId || inv.id !== excludeInvoiceId,
  );
  const billedByKey = new Map<string, number>();
  for (const inv of linked) {
    if (inv.installmentMode === "percent" || inv.installmentMode === "amount") continue;
    for (const item of inv.items) {
      if (item.unit === "Milestone") continue;
      const key = normalizeKey(item.description);
      if (!key) continue;
      billedByKey.set(key, (billedByKey.get(key) ?? 0) + item.qty);
    }
  }

  const source: Array<{ description: string; qty: number; unit: string; unitPrice: number }> =
    po.lineItems && po.lineItems.length > 0
      ? po.lineItems
      : po.items.map((item) => ({ ...item, unitPrice: 0 }));

  return source.map((item) => {
    const key = normalizeKey(item.description);
    const billedQty = roundMoney(billedByKey.get(key) ?? 0);
    const remainingQty = Math.max(0, roundMoney(item.qty - billedQty));
    return {
      description: item.description,
      unit: item.unit,
      unitPrice: item.unitPrice,
      orderedQty: item.qty,
      billedQty,
      remainingQty,
    };
  });
}

export function validateInstallmentAmount(
  grossAmount: number,
  remainingToInvoice: number,
): { ok: boolean; error?: string } {
  const amount = roundMoney(grossAmount);
  const remaining = roundMoney(remainingToInvoice);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: "Installment amount must be greater than zero." };
  }
  if (remaining <= MONEY_EPSILON) {
    return { ok: false, error: "This LPO has no remaining unbilled balance." };
  }
  if (amount > remaining + MONEY_EPSILON) {
    return {
      ok: false,
      error: `Amount exceeds remaining LPO balance by ${roundMoney(amount - remaining).toFixed(2)}.`,
    };
  }
  return { ok: true };
}

export function validateMilestonePlan(
  amounts: number[],
  remainingToInvoice: number,
): { ok: boolean; total: number; error?: string } {
  if (amounts.length < 1) {
    return { ok: false, total: 0, error: "Add at least one milestone." };
  }
  if (amounts.some((a) => !Number.isFinite(a) || a <= 0)) {
    return { ok: false, total: 0, error: "Every milestone amount must be greater than zero." };
  }
  const total = roundMoney(amounts.reduce((sum, a) => sum + a, 0));
  const check = validateInstallmentAmount(total, remainingToInvoice);
  return check.ok ? { ok: true, total } : { ok: false, total, error: check.error };
}

/**
 * Compute invoice payload linked back to both the parent LPO and (if present) Quotation.
 */
export function buildLinkedInvoiceDraft(params: {
  po: PurchaseOrder;
  date: string;
  dueDate: string;
  installmentMode: InstallmentMode;
  installmentLabel: string;
  installmentIndex: number;
  installmentPercent?: number;
  taxOnTop?: boolean;
  sourceItems?: LineItem[];
  items: LineItem[];
  taxRate: number;
  notes?: string;
  contactPerson?: string;
  trnNo?: string;
  prePrintedLetterhead?: boolean;
}): Omit<Invoice, "id" | "no"> {
  const { po } = params;
  return {
    date: params.date,
    dueDate: params.dueDate,
    clientId: po.clientId,
    projectName: po.projectName,
    contactPerson: params.contactPerson ?? po.contactPerson ?? "",
    trnNo: params.trnNo ?? po.trnNo ?? "",
    notes: params.notes ?? "",
    prePrintedLetterhead: params.prePrintedLetterhead ?? po.prePrintedLetterhead ?? false,
    lpoNo: po.poNo,
    lpoValue: roundMoney(po.value),
    purchaseOrderId: po.id,
    quotationId: po.quotationId,
    quotationNo: po.quotationNo,
    installmentLabel: params.installmentLabel,
    installmentMode: params.installmentMode,
    installmentPercent: params.installmentPercent,
    installmentIndex: params.installmentIndex,
    ...(params.taxOnTop ? { taxOnTop: true } : {}),
    ...(params.sourceItems && params.sourceItems.length > 0
      ? { sourceItems: params.sourceItems.map((item) => ({ ...item })) }
      : {}),
    items: params.items.map((item) => ({ ...item })),
    taxRate: params.taxRate,
    payments: [],
  };
}

export interface InvoicePrintSummary {
  /** Line items to show in the main Tax Invoice items table (original Quotation/LPO items for milestone invoices). */
  displayItems: LineItem[];
  /** True when the main table displays full Quotation/LPO items instead of the single milestone line item. */
  usingOriginalItems: boolean;
  /** Table subtotal/VAT/total matching displayItems (kept for reference). */
  tableSubtotal: number;
  tableVat: number;
  tableTotal: number;
  /** Reference label for the source document shown in the items table (e.g. "Quotation QTN-0010 / LPO-010"). */
  sourceRef: string;
  /** Human-readable installment / milestone label (e.g. "Advance Payment 50%", falls back to "—"). */
  installmentLabel: string;
  /** Totals row label for the installment subtotal (e.g. "Subtotal / 50% Advance Amount:"). */
  subtotalLabel: string;
  /** Dedicated installment row rendered right underneath original quotation items when usingOriginalItems is true. */
  installmentRow: { label: string; amount: number } | null;
  /** Exact billed subtotal (ex-VAT) of THIS invoice / installment. */
  installmentSubtotal: number;
  /** Strictly computed VAT on THIS installment subtotal (rounded to 2 decimals). */
  installmentVat: number;
  /** Exact billed grand total (incl. VAT) of THIS invoice / installment (installmentSubtotal + installmentVat). */
  installmentAmount: number;
  /** Paid to date on THIS invoice. */
  invoicePaidToDate: number;
  /** Remaining balance on THIS invoice. */
  invoiceRemaining: number;
  /** Parent LPO value when linked/known (null if absent). */
  lpoValue: number | null;
  /** Total paid across ALL invoices linked to the parent LPO (or invoicePaidToDate if unlinked). */
  lpoPaidToDate: number;
  /** Remaining LPO balance after payments (lpoValue - lpoPaidToDate), or null if no LPO value exists. */
  lpoRemaining: number | null;
  /** Remaining LPO balance strictly after invoicing this installment (chronologically through this invoice). */
  lpoRemainingAfterThis: number | null;
  /** Whether the invoice is linked to a parent LPO or has an LPO value. */
  hasParentLpo: boolean;
}

export const BANK_ACCOUNT_NAME = "Iron Peak Aluminium & Glass L.L.C";

/**
 * Ensure the bank details text shown on Tax Invoices includes the account holder name
 * "Iron Peak Aluminium & Glass L.L.C" without dropping the user's configured bank/IBAN info.
 */
export function formatInvoiceBankDetails(bankDetails: string): string {
  const trimmed = (bankDetails ?? "").trim();
  if (!trimmed) return `Account Name: ${BANK_ACCOUNT_NAME}`;
  if (/iron\s+peak/i.test(trimmed)) return trimmed;
  return `Account Name: ${BANK_ACCOUNT_NAME}\n${trimmed}`;
}

function formatInstallmentRowLabel(invoice: Invoice): string {
  const raw = invoice.installmentLabel?.trim();
  if (raw) {
    if (raw.includes("—")) return raw;
    if (invoice.installmentPercent !== undefined && !raw.includes("%")) {
      return `${raw} — ${invoice.installmentPercent}%`;
    }
    const trailPct = raw.match(/^(.*?)\s+(\d+(?:\.\d+)?%)$/);
    if (trailPct && !raw.includes("(") && !raw.includes("/")) {
      return `${trailPct[1].trim()} — ${trailPct[2]}`;
    }
    return raw;
  }
  if (invoice.installmentPercent !== undefined) {
    if (invoice.installmentIndex === 1) return `Advance Payment — ${invoice.installmentPercent}%`;
    return `Installment ${invoice.installmentIndex ?? ""} — ${invoice.installmentPercent}%`.replace(/\s+—/, " —").trim();
  }
  if (invoice.items.length === 1) {
    const desc = invoice.items[0].description.trim();
    const advMatch = desc.match(/^(advance\s*payment)\s*(?:—|-)?\s*(\d+(?:\.\d+)?%)/i);
    if (advMatch) return `Advance Payment — ${advMatch[2]}`;
  }
  if (invoice.installmentIndex !== undefined) {
    return invoice.installmentIndex === 1 ? "Advance Payment" : `Installment ${invoice.installmentIndex}`;
  }
  return "—";
}

const isMilestoneOnlyItems = (invoice: Invoice): boolean => {
  if (invoice.installmentMode === "percent" || invoice.installmentMode === "amount") return true;
  if (!invoice.items.length) return false;
  if (invoice.items.every((item) => item.unit === "Milestone")) return true;
  return (
    invoice.items.length === 1 &&
    /^\s*(advance\s*payment|milestone\s*\d+|installment\s*\d+)/i.test(invoice.items[0].description)
  );
};

/**
 * Resolve the line items and Installment & Balance summary for Tax Invoice preview & PDF rendering.
 * Keeps original Quotation / LPO line items visible on percentage or custom-amount milestone invoices
 * without altering accounting totals (`invoiceTotal`, `invoicePaid`, statements, or VAT reports).
 */
export function resolveInvoicePrintSummary(
  invoice: Invoice,
  purchaseOrders: PurchaseOrder[] = [],
  quotations: Quotation[] = [],
  allInvoices: Invoice[] = [],
): InvoicePrintSummary {
  const matchedPo = resolvePurchaseOrderForInvoice(invoice, purchaseOrders);
  const quoteNoNorm = normalizeKey(invoice.quotationNo || matchedPo?.quotationNo);
  const matchedQuote =
    (invoice.quotationId ? quotations.find((q) => q.id === invoice.quotationId) : undefined) ??
    (matchedPo?.quotationId ? quotations.find((q) => q.id === matchedPo.quotationId) : undefined) ??
    (quoteNoNorm ? quotations.find((q) => normalizeKey(q.no) === quoteNoNorm) : undefined);

  const milestoneSummary = isMilestoneOnlyItems(invoice);
  const candidateOriginal: LineItem[] =
    invoice.sourceItems && invoice.sourceItems.length > 0
      ? invoice.sourceItems
      : matchedPo?.lineItems && matchedPo.lineItems.length > 0
        ? matchedPo.lineItems
        : matchedQuote?.items && matchedQuote.items.length > 0
          ? matchedQuote.items
          : [];

  const usingOriginalItems = milestoneSummary && candidateOriginal.length > 0;
  const displayItems = usingOriginalItems ? candidateOriginal : invoice.items;

  const tableSubtotal = roundMoney(
    displayItems.reduce((sum, item) => sum + item.qty * item.unitPrice, 0),
  );
  const tableVat = roundMoney(tableSubtotal * (invoice.taxRate / 100));
  const tableTotal = roundMoney(tableSubtotal + tableVat);

  const quoteRef = invoice.quotationNo || matchedQuote?.no || matchedPo?.quotationNo || "";
  const lpoRef = invoice.lpoNo || matchedPo?.poNo || "";
  const sourceRef =
    quoteRef && lpoRef
      ? `Quotation ${quoteRef} / ${lpoRef}`
      : quoteRef
        ? `Quotation ${quoteRef}`
        : lpoRef
          ? `LPO ${lpoRef}`
          : "—";

  const installmentLabel = formatInstallmentRowLabel(invoice);
  const installmentSubtotal = roundMoney(invSubtotal(invoice));
  const installmentVat = roundMoney(installmentSubtotal * (invoice.taxRate / 100));
  const installmentAmount = roundMoney(installmentSubtotal + installmentVat);

  const invoicePaidToDate = roundMoney(invPaid(invoice));
  const invoiceRemaining = Math.max(0, roundMoney(installmentAmount - invoicePaidToDate));

  const subtotalLabel = "Subtotal:";
  const installmentRow = usingOriginalItems
    ? { label: installmentLabel !== "—" ? installmentLabel : "Installment Amount", amount: installmentSubtotal }
    : null;

  const lpoValue = matchedPo
    ? roundMoney(matchedPo.value)
    : invoice.lpoValue > 0
      ? roundMoney(invoice.lpoValue)
      : null;

  let lpoPaidToDate = invoicePaidToDate;
  let cumulativeInvoicedThroughThis = invoice.taxOnTop ? installmentSubtotal : installmentAmount;
  if (matchedPo && allInvoices.length > 0) {
    const linked = invoicesForPurchaseOrder(matchedPo, allInvoices);
    const hasCurrent = linked.some((x) => x.id === invoice.id);
    const pool = (hasCurrent ? linked : [...linked, invoice]).sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.installmentIndex ?? 999) - (b.installmentIndex ?? 999) ||
        a.no.localeCompare(b.no),
    );
    lpoPaidToDate = roundMoney(pool.reduce((sum, x) => sum + invPaid(x), 0));
    const thisIdx = pool.findIndex((x) => x.id === invoice.id);
    const upToThis = thisIdx >= 0 ? pool.slice(0, thisIdx + 1) : pool;
    cumulativeInvoicedThroughThis = roundMoney(
      upToThis.reduce((sum, x) => {
        const sub = roundMoney(invSubtotal(x));
        if (x.taxOnTop) return sum + sub;
        const vat = roundMoney(sub * (x.taxRate / 100));
        return sum + sub + vat;
      }, 0),
    );
  }

  const lpoRemaining =
    lpoValue !== null ? Math.max(0, roundMoney(lpoValue - lpoPaidToDate)) : null;
  const lpoRemainingAfterThis =
    lpoValue !== null ? Math.max(0, roundMoney(lpoValue - cumulativeInvoicedThroughThis)) : null;

  return {
    displayItems,
    usingOriginalItems,
    tableSubtotal,
    tableVat,
    tableTotal,
    sourceRef,
    installmentLabel,
    subtotalLabel,
    installmentRow,
    installmentSubtotal,
    installmentVat,
    installmentAmount,
    invoicePaidToDate,
    invoiceRemaining,
    lpoValue,
    lpoPaidToDate,
    lpoRemaining,
    lpoRemainingAfterThis,
    hasParentLpo: !!matchedPo || lpoValue !== null,
  };
}

export interface StatementRow {
  kind: "invoice" | "payment";
  date: string;
  project: string;
  invoiceRef: string;
  invoiceId: string;
  voucherNo?: string;
  installmentLabel?: string;
  lpoNo: string;
  quoteRef: string;
  lpoAmount: number;
  billed: number;
  paid: number;
  balance: number;
  invoiceStatus?: InvoicePaymentStatus;
}

export interface StatementVerificationCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface ClientStatementResult {
  rows: StatementRow[];
  lpoSummaries: LpoSummary[];
  totalLpo: number;
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
  checks: StatementVerificationCheck[];
  allChecksPassed: boolean;
}

/**
 * Chronological, reconciled client statement shared by both the Statements page
 * and the printable Statement PDF so both always stay strictly in sync.
 *
 * Key invariants:
 * - Same-day entries sort invoice (rank 0) before payment (rank 1), then invoice no & voucher order.
 * - Each unique LPO's value is counted and displayed in `lpoAmount` only once (never double-counted across installments).
 * - Running balance is strictly cumulative: previous + billed - paid.
 * - Explicit verification checks surface any discrepancy immediately.
 */
export function buildClientStatement(
  clientId: string,
  purchaseOrders: PurchaseOrder[],
  invoices: Invoice[],
  quotations: Quotation[] = [],
): ClientStatementResult {
  const clientPos = purchaseOrders.filter((po) => po.clientId === clientId);
  const clientInvs = invoices
    .filter((inv) => inv.clientId === clientId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.no.localeCompare(b.no));

  const quoteNoById = new Map(quotations.map((q) => [q.id, q.no]));
  const lpoSummaries = clientPos.map((po) => computeLpoSummary(po, invoices));

  // Track unique LPO keys so LPO values are never double-counted across milestone invoices.
  const seenLpoKeys = new Set<string>();
  const lpoKeyForInvoice = (inv: Invoice): string => {
    const matched = resolvePurchaseOrderForInvoice(inv, clientPos);
    if (matched) return `po:${matched.id}`;
    const numKey = normalizeKey(inv.lpoNo);
    return numKey ? `lpo:${numKey}` : `inv:${inv.id}`;
  };

  // Sum unique LPO values: all client PurchaseOrders + any legacy invoice-only LPOs.
  let totalLpo = 0;
  for (const po of clientPos) {
    totalLpo += po.value;
    seenLpoKeys.add(`po:${po.id}`);
  }
  const legacyLpoSeen = new Set<string>();
  for (const inv of clientInvs) {
    const matched = resolvePurchaseOrderForInvoice(inv, clientPos);
    if (matched) continue;
    const key = lpoKeyForInvoice(inv);
    if (legacyLpoSeen.has(key)) continue;
    legacyLpoSeen.add(key);
    totalLpo += inv.lpoValue || invTotal(inv);
  }
  totalLpo = roundMoney(totalLpo);

  // Build rows with deterministic tie-breakers so same-day invoices always precede their payments.
  type SortableRow = StatementRow & { sortRank: number; sortNo: string; sortSeq: number };
  const sortable: SortableRow[] = [];
  const displayedLpoKeys = new Set<string>();

  for (const inv of clientInvs) {
    const matchedPo = resolvePurchaseOrderForInvoice(inv, clientPos);
    const lpoKey = lpoKeyForInvoice(inv);
    const quoteRef =
      inv.quotationNo ||
      (inv.quotationId ? quoteNoById.get(inv.quotationId) : undefined) ||
      matchedPo?.quotationNo ||
      (matchedPo?.quotationId ? quoteNoById.get(matchedPo.quotationId) : undefined) ||
      "—";
    const showLpoAmount = !displayedLpoKeys.has(lpoKey);
    displayedLpoKeys.add(lpoKey);
    const lpoVal = matchedPo ? roundMoney(matchedPo.value) : roundMoney(inv.lpoValue);
    const billed = roundMoney(invTotal(inv));
    const status = invoicePaymentStatus(inv);

    sortable.push({
      kind: "invoice",
      date: inv.date,
      project: inv.projectName,
      invoiceRef: inv.no,
      invoiceId: inv.id,
      installmentLabel: inv.installmentLabel,
      lpoNo: inv.lpoNo || matchedPo?.poNo || "",
      quoteRef,
      lpoAmount: showLpoAmount ? lpoVal : 0,
      billed,
      paid: 0,
      balance: 0,
      invoiceStatus: status,
      sortRank: 0,
      sortNo: inv.no,
      sortSeq: 0,
    });

    inv.payments.forEach((p, idx) => {
      sortable.push({
        kind: "payment",
        date: p.date,
        project: inv.projectName,
        invoiceRef: `${inv.no} · ${p.voucherNo}`,
        invoiceId: inv.id,
        voucherNo: p.voucherNo,
        installmentLabel: inv.installmentLabel,
        lpoNo: inv.lpoNo || matchedPo?.poNo || "",
        quoteRef,
        lpoAmount: 0,
        billed: 0,
        paid: roundMoney(p.amount),
        balance: 0,
        invoiceStatus: status,
        sortRank: 1,
        sortNo: `${inv.no}:${p.voucherNo}`,
        sortSeq: idx,
      });
    });
  }

  sortable.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.sortRank - b.sortRank ||
      a.sortNo.localeCompare(b.sortNo) ||
      a.sortSeq - b.sortSeq,
  );

  let running = 0;
  let runningChainValid = true;
  const rows: StatementRow[] = sortable.map(({ sortRank: _r, sortNo: _n, sortSeq: _s, ...row }) => {
    const expected = roundMoney(running + row.billed - row.paid);
    running = expected;
    if (!Number.isFinite(running)) runningChainValid = false;
    return { ...row, balance: running };
  });

  const totalBilled = roundMoney(clientInvs.reduce((sum, inv) => sum + invTotal(inv), 0));
  const totalPaid = roundMoney(clientInvs.reduce((sum, inv) => sum + invPaid(inv), 0));
  const balanceDue = roundMoney(totalBilled - totalPaid);
  const sumInvoiceOutstandings = roundMoney(clientInvs.reduce((sum, inv) => sum + invOutstanding(inv), 0));
  const finalRunning = rows.length ? rows[rows.length - 1].balance : 0;

  // Verification checks
  const checks: StatementVerificationCheck[] = [];

  const balanceReconciled =
    runningChainValid &&
    Math.abs(finalRunning - balanceDue) <= MONEY_EPSILON &&
    Math.abs(balanceDue - sumInvoiceOutstandings) <= MONEY_EPSILON;
  checks.push({
    id: "running-balance",
    label: "Running balance reconciled",
    ok: balanceReconciled,
    detail: balanceReconciled
      ? `Final ledger balance (${finalRunning.toFixed(2)}) matches Billed − Paid (${balanceDue.toFixed(2)}) and invoice outstandings (${sumInvoiceOutstandings.toFixed(2)}).`
      : `Mismatch: ledger ${finalRunning.toFixed(2)} vs Billed − Paid ${balanceDue.toFixed(2)} vs invoice outstandings ${sumInvoiceOutstandings.toFixed(2)}.`,
  });

  const overInvoicedPos = lpoSummaries.filter((s) => s.overInvoiced);
  checks.push({
    id: "lpo-cap",
    label: "Invoices within LPO balances",
    ok: overInvoicedPos.length === 0,
    detail:
      overInvoicedPos.length === 0
        ? `All ${lpoSummaries.length} client LPO${lpoSummaries.length === 1 ? "" : "s"} are within their approved value.`
        : overInvoicedPos
            .map(
              (s) =>
                `${s.poNo} over-invoiced by ${roundMoney(s.totalInvoiced - s.lpoValue).toFixed(2)} (${s.totalInvoiced.toFixed(2)} / ${s.lpoValue.toFixed(2)})`,
            )
            .join("; "),
  });

  const overpaidInvs = clientInvs.filter((inv) => invPaid(inv) > invTotal(inv) + MONEY_EPSILON);
  const unpaidCount = clientInvs.filter((inv) => invoicePaymentStatus(inv) === "Unpaid").length;
  const paidCount = clientInvs.filter((inv) => invoicePaymentStatus(inv) === "Paid").length;
  checks.push({
    id: "payment-status",
    label: "Payment status strictly 100%-paid rule",
    ok: overpaidInvs.length === 0,
    detail:
      overpaidInvs.length === 0
        ? `${paidCount} Paid (100% settled), ${unpaidCount} Unpaid (<100% settled). No overpaid invoices.`
        : `Overpaid invoice(s): ${overpaidInvs.map((inv) => inv.no).join(", ")}.`,
  });

  const rowLpoSum = roundMoney(rows.reduce((sum, r) => sum + r.lpoAmount, 0));
  const uninvoicedPoTotal = roundMoney(
    lpoSummaries
      .filter((s) => s.invoicedCount === 0)
      .reduce((sum, s) => sum + s.lpoValue, 0),
  );
  const lpoNoDoubleCount = Math.abs(rowLpoSum + uninvoicedPoTotal - totalLpo) <= MONEY_EPSILON;
  checks.push({
    id: "lpo-no-double-count",
    label: "No LPO value double-counting",
    ok: lpoNoDoubleCount,
    detail: lpoNoDoubleCount
      ? `Unique LPO total ${totalLpo.toFixed(2)} (${rowLpoSum.toFixed(2)} on invoiced rows + ${uninvoicedPoTotal.toFixed(2)} unbilled).`
      : `Mismatch: row LPO sum ${rowLpoSum.toFixed(2)} + unbilled ${uninvoicedPoTotal.toFixed(2)} vs unique total ${totalLpo.toFixed(2)}.`,
  });

  const brokenLinks = clientInvs.filter(
    (inv) => inv.purchaseOrderId && !purchaseOrders.some((po) => po.id === inv.purchaseOrderId && po.clientId === clientId),
  );
  checks.push({
    id: "parent-links",
    label: "LPO & Quotation links intact",
    ok: brokenLinks.length === 0,
    detail:
      brokenLinks.length === 0
        ? `All linked milestone invoices point to valid client LPO records.`
        : `Broken LPO link(s) on invoice(s): ${brokenLinks.map((inv) => inv.no).join(", ")}.`,
  });

  return {
    rows,
    lpoSummaries,
    totalLpo,
    totalBilled,
    totalPaid,
    balanceDue,
    checks,
    allChecksPassed: checks.every((c) => c.ok),
  };
}
