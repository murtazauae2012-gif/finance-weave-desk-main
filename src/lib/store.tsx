import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { PAGE_MARGIN_LOCK_KEY, parseLockedPageMargins, type LockedPageMargins } from "@/lib/locked-page-margins";
import {
  DOCUMENT_LAYOUT_STORAGE_KEY,
  defaultDocumentLayout,
  parseDocumentLayout,
  type DocumentLayoutSettings,
} from "@/lib/typography-layout";
import { invoicePaymentStatus, type InstallmentMode, type InvoicePaymentStatus } from "@/lib/lpo-workflow";

export { invoicePaymentStatus, type InstallmentMode, type InvoicePaymentStatus };

export type ExpenseCategory = "Material" | "Petrol" | "Rent" | "Other";
export type QuoteStatus = "Draft" | "Sent" | "Approved" | "Rejected";

export interface Client {
  id: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
  trnNo: string;
}

export interface Product {
  id: string;
  name: string;
  unit: string;
  price: number;
  description: string;
}

export interface LineItem {
  description: string;
  qty: number;
  unit: string;
  unitPrice: number;
}

export interface Payment {
  voucherNo: string;
  date: string;
  mode: string;
  bank: string;
  amount: number;
}

export interface Invoice {
  id: string;
  no: string;
  date: string;
  clientId: string;
  projectName: string;
  contactPerson?: string;
  trnNo?: string;
  dueDate?: string;
  notes?: string;
  prePrintedLetterhead?: boolean;
  lpoNo: string;
  lpoValue: number;
  purchaseOrderId?: string;
  quotationId?: string;
  quotationNo?: string;
  installmentLabel?: string;
  installmentMode?: InstallmentMode;
  installmentPercent?: number;
  installmentIndex?: number;
  /** True when the milestone amount/percentage is treated as ex-VAT and VAT is added on top. */
  taxOnTop?: boolean;
  /** Original Quotation / LPO line items preserved for display on milestone invoices without altering billed totals. */
  sourceItems?: LineItem[];
  items: LineItem[];
  taxRate: number;
  payments: Payment[];
}

export interface Quotation {
  id: string;
  no: string;
  date: string;
  validUntil: string;
  clientId: string;
  projectName: string;
  contactPerson?: string;
  trnNo?: string;
  notes?: string;
  prePrintedLetterhead?: boolean;
  items: LineItem[];
  taxRate: number;
  status: QuoteStatus;
}

export interface Expense {
  id: string;
  date: string;
  projectId: string | "GENERAL";
  vendor: string;
  category: ExpenseCategory;
  refNo: string;
  amount: number;
  vat: number;
  trnNo?: string;
  emirate?: string;
  billImage?: string;
}

export interface DeliveryItem {
  description: string;
  qty: number;
  unit: string;
}

/** Client's purchase order / LPO received by the company. */
export interface PurchaseOrder {
  id: string;
  poNo: string;
  date: string;
  clientId: string;
  projectName: string;
  projectLocation: string;
  value: number;
  notes?: string;
  items: DeliveryItem[];
  lineItems?: LineItem[];
  quotationId?: string;
  quotationNo?: string;
  taxRate?: number;
  contactPerson?: string;
  trnNo?: string;
  prePrintedLetterhead?: boolean;
}

export interface DeliveryNote {
  id: string;
  no: string;
  date: string;
  clientId: string;
  contactPerson?: string;
  trnNo?: string;
  projectName: string;
  projectLocation: string;
  poNo: string;
  poDate?: string;
  poValue?: number;
  purchaseOrderId?: string;
  invoiceId?: string;
  items: DeliveryItem[];
  notes?: string;
  prePrintedLetterhead?: boolean;
}

export const EMIRATES = [
  "Abu Dhabi",
  "Dubai",
  "Sharjah",
  "Ajman",
  "Umm Al Quwain",
  "Ras Al Khaimah",
  "Fujairah",
] as const;

export interface Settings {
  companyName: string;
  companyTagline: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  currency: string;
  vatRate: number;
  bankDetails: string;
  logo: string;
  /** Data URL of a custom A4 letterhead image used when printing on pre-printed letterhead */
  letterhead: string;
  /** Printed page left/right margins in mm (default 12 = original layout) */
  pageMarginLeft: number;
  pageMarginRight: number;
  autoAmountWidth: boolean;
  documentLayout: DocumentLayoutSettings;
  lockedPageMargins?: LockedPageMargins | null;
  nextInvoiceNo: string;
  nextQuotationNo: string;
  nextDeliveryNoteNo?: string;
}

/** Increments the trailing digit group of a number format, preserving padding. */
export const nextSequence = (value: string): string => {
  const m = value.match(/^(.*?)(\d+)(\D*)$/);
  if (!m) return `${value}-2`;
  const [, prefix, digits, suffix] = m;
  const incremented = String(Number(digits) + 1).padStart(digits.length, "0");
  return `${prefix}${incremented}${suffix}`;
};

// ------- helpers -------
export const money = (n: number, cur = "AED") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: 2 }).format(n || 0);

export const invoiceSubtotal = (inv: Invoice) =>
  inv.items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
export const invoiceTax = (inv: Invoice) => invoiceSubtotal(inv) * (inv.taxRate / 100);
export const invoiceTotal = (inv: Invoice) => invoiceSubtotal(inv) + invoiceTax(inv);
export const invoicePaid = (inv: Invoice) => inv.payments.reduce((s, p) => s + p.amount, 0);
export const invoiceOutstanding = (inv: Invoice) => invoiceTotal(inv) - invoicePaid(inv);

export const quoteSubtotal = (q: Quotation) =>
  q.items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
export const quoteTotal = (q: Quotation) => quoteSubtotal(q) * (1 + q.taxRate / 100);

export const expenseTotal = (e: Expense) => e.amount + e.vat;

// ------- seed data -------
const seedClients: Client[] = [
  { id: "CL-001", name: "Emirates Marina Developments", contact: "Ahmed Al Marri", phone: "+971 50 445 7821", email: "projects@emiratesmarina.ae", address: "Dubai Marina, Tower 7, UAE", trnNo: "" },
  { id: "CL-002", name: "Nakheel Interiors LLC", contact: "Fatima Hussein", phone: "+971 52 334 1187", email: "purchasing@nakheelint.com", address: "Al Quoz Industrial 3, Dubai", trnNo: "" },
  { id: "CL-003", name: "Sharjah Facade Contractors", contact: "Rakesh Menon", phone: "+971 55 991 4432", email: "r.menon@sharjahfacade.ae", address: "Industrial Area 12, Sharjah", trnNo: "" },
];

const seedProducts: Product[] = [
  { id: "P-001", name: "Slimline Sliding Door Frame", unit: "Sft", price: 185, description: "Aluminum slimline frame, powder coated" },
  { id: "P-002", name: "Double Glazed Glass Panel 8+12+8", unit: "Sft", price: 95, description: "Tempered DGU panel, low-e coated" },
  { id: "P-003", name: "Custom Structural Bracket", unit: "Pcs", price: 45, description: "Fabricated MS bracket, galvanized" },
  { id: "P-004", name: "Site Installation Labor", unit: "Job", price: 2500, description: "Full crew installation service" },
  { id: "P-005", name: "Aluminum Curtain Wall System", unit: "Sft", price: 220, description: "Unitised curtain wall, thermal break" },
];

const seedInvoices: Invoice[] = [
  {
    id: "IV-1", no: "20260215-INV01", date: "2026-02-15",
    clientId: "CL-001", projectName: "Marina Tower 7 - Facade Package",
    lpoNo: "LPO-EMD-2026-014", lpoValue: 340000,
    purchaseOrderId: "PO-1", quotationId: "QT-1", quotationNo: "20260130-QT01",
    installmentLabel: "Milestone 1", installmentMode: "items", installmentIndex: 1,
    items: [
      { description: "Aluminum Curtain Wall System", qty: 850, unit: "Sft", unitPrice: 220 },
      { description: "Site Installation Labor", qty: 1, unit: "Job", unitPrice: 42000 },
    ],
    taxRate: 5,
    payments: [
      { voucherNo: "PV-2201", date: "2026-03-02", mode: "Bank Transfer", bank: "Emirates NBD", amount: 120000 },
      { voucherNo: "PV-2244", date: "2026-04-11", mode: "Cheque", bank: "ADCB", amount: 80000 },
    ],
  },
  {
    id: "IV-2", no: "20260318-INV02", date: "2026-03-18",
    clientId: "CL-002", projectName: "Palm Villa 42 - Sliding Doors",
    lpoNo: "LPO-NAK-042", lpoValue: 123900,
    purchaseOrderId: "PO-2", quotationId: "QT-2", quotationNo: "20260305-QT02",
    installmentLabel: "Milestone 1", installmentMode: "items", installmentIndex: 1,
    items: [
      { description: "Slimline Sliding Door Frame", qty: 420, unit: "Sft", unitPrice: 185 },
      { description: "Double Glazed Glass Panel 8+12+8", qty: 380, unit: "Sft", unitPrice: 95 },
      { description: "Site Installation Labor", qty: 1, unit: "Job", unitPrice: 4200 },
    ],
    taxRate: 5,
    payments: [
      { voucherNo: "PV-3110", date: "2026-04-05", mode: "Bank Transfer", bank: "Emirates NBD", amount: 60000 },
    ],
  },
  {
    id: "IV-3", no: "20260428-INV03", date: "2026-04-28",
    clientId: "CL-003", projectName: "SFC Warehouse Skylight",
    lpoNo: "LPO-SFC-2026-008", lpoValue: 76500,
    items: [
      { description: "Custom Structural Bracket", qty: 220, unit: "Pcs", unitPrice: 45 },
      { description: "Double Glazed Glass Panel 8+12+8", qty: 480, unit: "Sft", unitPrice: 95 },
      { description: "Site Installation Labor", qty: 1, unit: "Job", unitPrice: 8500 },
    ],
    taxRate: 5,
    payments: [],
  },
];

const seedQuotations: Quotation[] = [
  {
    id: "QT-1", no: "20260130-QT01", date: "2026-01-30", validUntil: "2026-03-01",
    clientId: "CL-001", projectName: "Marina Tower 7 - Facade Package",
    items: [
      { description: "Aluminum Curtain Wall System", qty: 850, unit: "Sft", unitPrice: 220 },
      { description: "Site Installation Labor", qty: 1, unit: "Job", unitPrice: 42000 },
    ],
    taxRate: 5, status: "Approved",
  },
  {
    id: "QT-2", no: "20260305-QT02", date: "2026-03-05", validUntil: "2026-04-05",
    clientId: "CL-002", projectName: "Palm Villa 42 - Sliding Doors",
    items: [
      { description: "Slimline Sliding Door Frame", qty: 420, unit: "Sft", unitPrice: 185 },
      { description: "Double Glazed Glass Panel 8+12+8", qty: 380, unit: "Sft", unitPrice: 95 },
    ],
    taxRate: 5, status: "Approved",
  },
  {
    id: "QT-3", no: "20260510-QT03", date: "2026-05-10", validUntil: "2026-06-10",
    clientId: "CL-003", projectName: "SFC Office Partition Upgrade",
    items: [
      { description: "Slimline Sliding Door Frame", qty: 220, unit: "Sft", unitPrice: 185 },
    ],
    taxRate: 5, status: "Sent",
  },
  {
    id: "QT-4", no: "20260612-QT04", date: "2026-06-12", validUntil: "2026-07-12",
    clientId: "CL-001", projectName: "Marina Retail Storefront",
    items: [
      { description: "Aluminum Curtain Wall System", qty: 180, unit: "Sft", unitPrice: 220 },
    ],
    taxRate: 5, status: "Draft",
  },
];

const seedExpenses: Expense[] = [
  { id: "EX-001", date: "2026-02-18", projectId: "IV-1", vendor: "Alupco Trading LLC", category: "Material", refNo: "INV-88214", amount: 88500, vat: 4425 },
  { id: "EX-002", date: "2026-02-22", projectId: "IV-1", vendor: "Guardian Glass ME", category: "Material", refNo: "INV-77120", amount: 42300, vat: 2115 },
  { id: "EX-003", date: "2026-02-25", projectId: "IV-1", vendor: "ENOC Station 42", category: "Petrol", refNo: "FR-4471", amount: 850, vat: 42.5 },
  { id: "EX-004", date: "2026-03-01", projectId: "GENERAL", vendor: "Al Quoz Warehouse Mgmt", category: "Rent", refNo: "RNT-MAR26", amount: 18000, vat: 900 },
  { id: "EX-005", date: "2026-03-10", projectId: "IV-2", vendor: "Alupco Trading LLC", category: "Material", refNo: "INV-88891", amount: 34200, vat: 1710 },
  { id: "EX-006", date: "2026-03-15", projectId: "IV-2", vendor: "Emarat Delivery Fuel", category: "Petrol", refNo: "FR-5510", amount: 620, vat: 31 },
  { id: "EX-007", date: "2026-03-20", projectId: "GENERAL", vendor: "DEWA", category: "Other", refNo: "UTIL-MAR", amount: 2400, vat: 120 },
  { id: "EX-008", date: "2026-04-01", projectId: "GENERAL", vendor: "Al Quoz Warehouse Mgmt", category: "Rent", refNo: "RNT-APR26", amount: 18000, vat: 900 },
  { id: "EX-009", date: "2026-04-12", projectId: "IV-3", vendor: "Metal Works FZE", category: "Material", refNo: "INV-11220", amount: 9800, vat: 490 },
  { id: "EX-010", date: "2026-04-18", projectId: "IV-3", vendor: "Guardian Glass ME", category: "Material", refNo: "INV-77441", amount: 22800, vat: 1140 },
  { id: "EX-011", date: "2026-04-22", projectId: "IV-3", vendor: "ENOC Station 42", category: "Petrol", refNo: "FR-6031", amount: 410, vat: 20.5 },
  { id: "EX-012", date: "2026-05-02", projectId: "GENERAL", vendor: "Hilti ME", category: "Other", refNo: "INV-99001", amount: 3600, vat: 180 },
];

const seedSettings: Settings = {
  companyName "IRON PEAK ALUMINIUM AND GLASS WORKS LLC"
  companyTagline: "Aluminum Fabrication & Custom Glass Works",
  companyAddress: "Mussafah Industrial Area, Abu Dhabi, United Arab Emirates",
  companyPhone: "+91 2 550 6323",
  companyEmail[EMAIL_ADDRESS]help@ironpeakae.com",
  currency: "AED",
  vatRate: 5,
  bankDetails: "Account Name: Iron Peak Aluminium & Glass L.L.C  •  Emirates NBD  •  A/C: 1023 4455 6677  •  IBAN: AE12 0260 0010 2344 5566 778",
  logo: "",
  letterhead: "",
  pageMarginLeft: 12,
  pageMarginRight: 12,
  autoAmountWidth: true,
  documentLayout: defaultDocumentLayout(),
  nextInvoiceNo: "INV-0004",
  nextQuotationNo: "QTN-0005",
  nextDeliveryNoteNo: "DN-0001",
};

const seedPurchaseOrders: PurchaseOrder[] = [
  {
    id: "PO-1", poNo: "LPO-EMD-2026-014", date: "2026-02-10", clientId: "CL-001",
    projectName: "Marina Tower 7 - Facade Package", projectLocation: "Dubai Marina, Tower 7", value: 340000,
    quotationId: "QT-1", quotationNo: "20260130-QT01", taxRate: 5,
    items: [
      { description: "Aluminum Curtain Wall System", qty: 850, unit: "Sft" },
      { description: "Site Installation Labor", qty: 1, unit: "Job" },
    ],
    lineItems: [
      { description: "Aluminum Curtain Wall System", qty: 850, unit: "Sft", unitPrice: 220 },
      { description: "Site Installation Labor", qty: 1, unit: "Job", unitPrice: 42000 },
    ],
  },
  {
    id: "PO-2", poNo: "LPO-NAK-042", date: "2026-03-12", clientId: "CL-002",
    projectName: "Palm Villa 42 - Sliding Doors", projectLocation: "Palm Jumeirah, Villa 42", value: 123900,
    quotationId: "QT-2", quotationNo: "20260305-QT02", taxRate: 5,
    items: [
      { description: "Slimline Sliding Door Frame", qty: 420, unit: "Sft" },
      { description: "Double Glazed Glass Panel 8+12+8", qty: 380, unit: "Sft" },
      { description: "Site Installation Labor", qty: 1, unit: "Job" },
    ],
    lineItems: [
      { description: "Slimline Sliding Door Frame", qty: 420, unit: "Sft", unitPrice: 185 },
      { description: "Double Glazed Glass Panel 8+12+8", qty: 380, unit: "Sft", unitPrice: 95 },
      { description: "Site Installation Labor", qty: 1, unit: "Job", unitPrice: 4200 },
    ],
  },
];

// ------- context -------
interface Store {
  clients: Client[];
  products: Product[];
  invoices: Invoice[];
  quotations: Quotation[];
  expenses: Expense[];
  settings: Settings;
  purchaseOrders: PurchaseOrder[];
  deliveryNotes: DeliveryNote[];
  savePurchaseOrder: (p: Omit<PurchaseOrder, "id">, id?: string) => PurchaseOrder;
  deletePurchaseOrder: (id: string) => void;
  saveDeliveryNote: (d: Omit<DeliveryNote, "id" | "no">, id?: string) => DeliveryNote | null;
  deleteDeliveryNote: (id: string) => void;
  addClient: (c: Omit<Client, "id">) => void;
  addProduct: (p: Omit<Product, "id">) => void;
  addInvoice: (i: Omit<Invoice, "id" | "no">) => Invoice;
  addInvoicesBatch: (items: Omit<Invoice, "id" | "no">[]) => Invoice[];
  updateInvoice: (id: string, i: Partial<Omit<Invoice, "id" | "no">>) => void;
  deleteInvoice: (id: string) => void;
  addPayment: (invoiceId: string, p: Payment) => void;
  addQuotation: (q: Omit<Quotation, "id" | "no">) => void;
  updateQuotation: (id: string, q: Partial<Omit<Quotation, "id" | "no">>) => void;
  deleteQuotation: (id: string) => void;
  updateQuoteStatus: (id: string, status: QuoteStatus) => void;
  convertQuoteToInvoice: (id: string) => Invoice | null;
  addExpense: (e: Omit<Expense, "id">) => void;
  updateSettings: (s: Partial<Settings>) => void;
}

const StoreCtx = createContext<Store | null>(null);


export function StoreProvider({ children }: { children: ReactNode }) {
  const [clients, setClients] = useState(seedClients);
  const [products, setProducts] = useState(seedProducts);
  const [invoices, setInvoices] = useState(seedInvoices);
  const [quotations, setQuotations] = useState(seedQuotations);
  const [expenses, setExpenses] = useState(seedExpenses);
  const [settings, setSettings] = useState(seedSettings);
  const [purchaseOrders, setPurchaseOrders] = useState(seedPurchaseOrders);
  const [deliveryNotes, setDeliveryNotes] = useState<DeliveryNote[]>([]);
  const [marginLockLoaded, setMarginLockLoaded] = useState(false);
  const [documentLayoutLoaded, setDocumentLayoutLoaded] = useState(false);

  useEffect(() => {
    try {
      const lockedPageMargins = parseLockedPageMargins(localStorage.getItem(PAGE_MARGIN_LOCK_KEY));
      const documentLayout = parseDocumentLayout(localStorage.getItem(DOCUMENT_LAYOUT_STORAGE_KEY));
      setSettings((prev) => ({
        ...prev,
        documentLayout,
        ...(lockedPageMargins ? { lockedPageMargins, pageMarginLeft: lockedPageMargins.left, pageMarginRight: lockedPageMargins.right } : {}),
      }));
    } catch { /* Browser storage may be unavailable; retain original defaults. */ }
    setMarginLockLoaded(true);
    setDocumentLayoutLoaded(true);
  }, []);

  useEffect(() => {
    if (!documentLayoutLoaded) return;
    try {
      localStorage.setItem(DOCUMENT_LAYOUT_STORAGE_KEY, JSON.stringify(settings.documentLayout));
    } catch { /* Keep the in-session layout when browser storage is unavailable. */ }
  }, [documentLayoutLoaded, settings.documentLayout]);

  useEffect(() => {
    if (!marginLockLoaded) return;
    try {
      if (settings.lockedPageMargins) localStorage.setItem(PAGE_MARGIN_LOCK_KEY, JSON.stringify(settings.lockedPageMargins));
      else localStorage.removeItem(PAGE_MARGIN_LOCK_KEY);
    } catch { /* Keep the in-session settings when browser storage is unavailable. */ }
  }, [marginLockLoaded, settings.lockedPageMargins]);

  const value: Store = {
    clients, products, invoices, quotations, expenses, settings, purchaseOrders, deliveryNotes,
    savePurchaseOrder: (p, id) => {
      if (id) {
        const updated: PurchaseOrder = { ...p, id };
        setPurchaseOrders((prev) => prev.map((x) => (x.id === id ? { ...x, ...p } : x)));
        return updated;
      }
      const created: PurchaseOrder = { ...p, id: `PO-${Date.now()}-${Math.floor(Math.random() * 1000)}` };
      setPurchaseOrders((prev) => [...prev, created]);
      return created;
    },
    deletePurchaseOrder: (id) => {
      setPurchaseOrders((prev) => prev.filter((x) => x.id !== id));
      setDeliveryNotes((prev) => prev.map((d) => (d.purchaseOrderId === id ? { ...d, purchaseOrderId: undefined } : d)));
      setInvoices((prev) => prev.map((iv) => (iv.purchaseOrderId === id ? { ...iv, purchaseOrderId: undefined } : iv)));
    },
    saveDeliveryNote: (d, id) => {
      if (id) {
        setDeliveryNotes((prev) => prev.map((x) => (x.id === id ? { ...x, ...d } : x)));
        return null;
      }
      const dn: DeliveryNote = { ...d, id: `DN-${Date.now()}`, no: settings.nextDeliveryNoteNo ?? "DN-0001" };
      setDeliveryNotes((prev) => [...prev, dn]);
      setSettings((prev) => ({ ...prev, nextDeliveryNoteNo: nextSequence(prev.nextDeliveryNoteNo ?? "DN-0001") }));
      return dn;
    },
    deleteDeliveryNote: (id) => setDeliveryNotes((prev) => prev.filter((x) => x.id !== id)),
    addClient: (c) => setClients((prev) => [...prev, { ...c, id: `CL-${String(prev.length + 1).padStart(3, "0")}` }]),
    addProduct: (p) => setProducts((prev) => [...prev, { ...p, id: `P-${String(prev.length + 1).padStart(3, "0")}` }]),
    addInvoice: (i) => {
      const no = settings.nextInvoiceNo;
      const inv: Invoice = { ...i, id: `IV-${Date.now()}`, no };
      setInvoices((prev) => [...prev, inv]);
      setSettings((prev) => ({ ...prev, nextInvoiceNo: nextSequence(prev.nextInvoiceNo) }));
      return inv;
    },
    addInvoicesBatch: (list) => {
      if (!list.length) return [];
      let nextNo = settings.nextInvoiceNo;
      const baseTime = Date.now();
      const created: Invoice[] = list.map((item, idx) => {
        const inv: Invoice = { ...item, id: `IV-${baseTime}-${idx}`, no: nextNo };
        nextNo = nextSequence(nextNo);
        return inv;
      });
      setInvoices((prev) => [...prev, ...created]);
      setSettings((prev) => ({ ...prev, nextInvoiceNo: nextNo }));
      return created;
    },
    updateInvoice: (id, patch) =>
      setInvoices((prev) => prev.map((iv) => (iv.id === id ? { ...iv, ...patch } : iv))),
    deleteInvoice: (id) => {
      setInvoices((prev) => prev.filter((iv) => iv.id !== id));
      setDeliveryNotes((prev) => prev.map((d) => (d.invoiceId === id ? { ...d, invoiceId: undefined } : d)));
    },
    addPayment: (invoiceId, p) =>
      setInvoices((prev) => prev.map((iv) => iv.id === invoiceId ? { ...iv, payments: [...iv.payments, p] } : iv)),
    addQuotation: (q) => {
      const no = settings.nextQuotationNo;
      setQuotations((prev) => [...prev, { ...q, id: `QT-${Date.now()}`, no }]);
      setSettings((prev) => ({ ...prev, nextQuotationNo: nextSequence(prev.nextQuotationNo) }));
    },
    updateQuotation: (id, patch) =>
      setQuotations((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q))),
    deleteQuotation: (id) => {
      setQuotations((prev) => prev.filter((q) => q.id !== id));
      setPurchaseOrders((prev) => prev.map((po) => (po.quotationId === id ? { ...po, quotationId: undefined } : po)));
      setInvoices((prev) => prev.map((iv) => (iv.quotationId === id ? { ...iv, quotationId: undefined } : iv)));
    },
    updateQuoteStatus: (id, status) =>
      setQuotations((prev) => prev.map((q) => q.id === id ? { ...q, status } : q)),
    convertQuoteToInvoice: (id) => {
      const q = quotations.find((x) => x.id === id);
      if (!q) return null;
      const client = clients.find((item) => item.id === q.clientId);
      const no = settings.nextInvoiceNo;
      const inv: Invoice = {
        id: `IV-${Date.now()}`, no, date: new Date().toISOString().slice(0, 10),
        clientId: q.clientId, projectName: q.projectName, lpoNo: "", lpoValue: quoteTotal(q),
        quotationId: q.id, quotationNo: q.no,
        contactPerson: q.contactPerson ?? client?.contact,
        trnNo: q.trnNo ?? client?.trnNo,
        dueDate: q.validUntil,
        notes: q.notes,
        prePrintedLetterhead: q.prePrintedLetterhead,
        items: q.items.map((item) => ({ ...item })), taxRate: q.taxRate, payments: [],
      };
      setInvoices((prev) => [...prev, inv]);
      setSettings((prev) => ({ ...prev, nextInvoiceNo: nextSequence(prev.nextInvoiceNo) }));
      return inv;
    },
    addExpense: (e) => setExpenses((prev) => [...prev, { ...e, id: `EX-${String(prev.length + 1).padStart(3, "0")}` }]),
    updateSettings: (s) => setSettings((prev) => {
      const next = { ...prev, ...s };
      if (prev.lockedPageMargins && s.lockedPageMargins !== null) {
        next.lockedPageMargins = prev.lockedPageMargins;
        next.pageMarginLeft = prev.lockedPageMargins.left;
        next.pageMarginRight = prev.lockedPageMargins.right;
      }
      return next;
    }),
  };

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const s = useContext(StoreCtx);
  if (!s) throw new Error("useStore must be inside StoreProvider");
  return s;
}
