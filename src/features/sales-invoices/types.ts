import type {
  InvoiceAllocation,
  PaymentStatus,
} from "@/features/purchase-invoices/types";
import type { DatePreset } from "@/features/vouchers/filters";
import type {
  PaymentMethod,
  UserRef,
  VoucherStatus,
} from "@/features/vouchers/types";

// The backend's sales-invoices module (sales-invoice.service.ts,
// dto/sales-invoice.dto.ts). Dates arrive as ISO strings.

export type { InvoiceAllocation, PaymentStatus };

export type DiscountType = "amount" | "percent";

/** tax = SI- tax invoice; non_vat = SNV- plain invoice, VAT 0. */
export type InvoiceKind = "tax" | "non_vat";

/** GET /sales-invoices item. */
export interface SalesInvoiceRow {
  id: string;
  voucherNo: string;
  voucherDate: string;
  invoiceKind?: InvoiceKind;
  customer: { id: string; name: string | null };
  location: { id: string; name: string | null };
  soldBy: { id: string; name: string };
  dueDate: string;
  lineCount: number;
  taxableTotal: number;
  totalTax: number;
  netTotal: number;
  paidAmount: number;
  balance: number;
  paymentStatus: PaymentStatus;
  overdue: boolean;
  status: VoucherStatus;
  createdBy: UserRef | null;
  createdAt: string | null;
  updatedBy: UserRef | null;
  updatedAt: string | null;
  commentCount: number;
}

export interface SalesInvoicePage {
  items: SalesInvoiceRow[];
  page: number;
  pageSize: number;
  /** netTotal and outstanding leave out cancelled invoices. */
  summary: { count: number; netTotal: number; outstanding: number };
}

export interface SalesInvoiceFilters {
  range: DatePreset;
  from: string;
  to: string;
  status: "all" | "posted" | "cancelled";
  paymentStatus: PaymentStatus | "all";
  /** Type filter on the Sales Invoices list; the Non-VAT list is always non_vat. */
  kind: "all" | InvoiceKind;
  customerId: string;
  locationId: string;
  soldById: string;
  /** Invoice number. */
  q: string;
  page: number;
}

/** One product's line, with the product resolved; amounts from the backend. */
export interface SalesInvoiceLine {
  /** The line's id: what a return names. */
  _id?: string;
  /** Quantity already returned. */
  returnedQty?: number;
  productId: string;
  code: string | null;
  name: string | null;
  unit: string | null;
  qty: number;
  rate: number;
  discount: number;
  discountType?: DiscountType;
  discountValue?: number;
  /** Share of the invoice discount. */
  allocatedDiscount?: number;
  amount: number;
  vatRate: number;
  vat: number;
  netAmount: number;
  /** FIFO cost: only with products:view-cost. */
  unitCost?: number;
  costAmount?: number;
  uncosted?: boolean;
}

/** What the form submits. */
export interface SalesInvoiceInput {
  date: string;
  customerId: string;
  locationId: string;
  soldById: string;
  dueDate: string;
  remarks: string;
  lines: {
    productId: string;
    qty: number;
    rate: number;
    discountType: DiscountType;
    discountValue: number;
    vatRate: number;
  }[];
  discountType: DiscountType;
  discountValue: number;
  /** New invoices only: money taken at the sale. */
  payNow: {
    method: PaymentMethod;
    accountId: string | null;
    amount: number;
    chequeNumber: string;
    chequeDate: string;
    chequeBankName: string;
    paymentReference: string;
  } | null;
  /** Confirms going over the customer's credit limit. */
  acknowledgeCredit: boolean;
}
