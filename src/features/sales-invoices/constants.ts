import type { VoucherConfig } from "@/features/vouchers/config";

import type { InvoiceKind } from "./types";

export const SALES_INVOICES_PATH =
  "/accounting-inventory/transactions/sales-invoices";
export const NON_VAT_INVOICES_PATH =
  "/accounting-inventory/transactions/non-vat-invoices";
export const SALES_INVOICES_PAGE_SIZE = 20;

export function invoicesPath(kind: InvoiceKind): string {
  return kind === "non_vat" ? NON_VAT_INVOICES_PATH : SALES_INVOICES_PATH;
}

export function invoicePath(kind: InvoiceKind, id: string): string {
  return `${invoicesPath(kind)}/${encodeURIComponent(id)}`;
}

/** Audit and comments entity type (backend SALES_INVOICE_ENTITY_TYPE). */
export const SALES_INVOICE_ENTITY_TYPE = "sales-invoice";

export function salesInvoicePath(id: string): string {
  return `${SALES_INVOICES_PATH}/${encodeURIComponent(id)}`;
}

/** Lets the shared voucher view, its cancel dialog, PDF and Activity panel
 * show sales invoices; the list and form are this feature's own. */
export const SALES_INVOICE_CONFIG: VoucherConfig = {
  basePath: SALES_INVOICES_PATH,
  pdfApiBase: "/api/sales-invoices",
  pdfFilename: "sales-invoice.pdf",
  printType: "taxInvoice",
  entityType: SALES_INVOICE_ENTITY_TYPE,
  title: "Sales Invoices",
  description: "Sales to customers: stock out of a location, owed or paid.",
  singular: "Sales Invoice",
  noun: "sales invoice",
  Noun: "Sales Invoice",
  nounPlural: "sales invoices",
  NounPlural: "Sales Invoices",
  permissionPrefix: "sales-invoices",
  collectorFor: "receipt",
  lineAccountTypes: [],
  showPaymentDetails: false,
  printBalance: true,
  cancelLabel: "Delete",
  addPartyKind: "customer",
  copy: {
    headerLabel: "Customer",
    headerFilterAny: "",
    counterpartyLabel: "Product",
    collectorLabel: "Sold By",
    totalLabel: "Net total",
    createButton: "New Sales Invoice",
    firstCreateButton: "Make a sale",
    firstRunText: "",
    emptyMonthText: "",
    newDescription: "",
    editDescription: "",
    addLinePlaceholder: "",
    addLineSearchPlaceholder: "",
    addLineEmpty: "",
    addLineEmptyNoAdd: "",
    linesEmpty: "",
    accountFilterPlaceholder: "",
    accountFilterSearchPlaceholder: "",
    accountFilterEmpty: "",
    searchPlaceholder: "",
    commentsPlaceholder: "",
    headerRequired: "",
    collectorRequired: "",
    linesRequired: "Add at least one product.",
    inactivePartyHint: "Sales need an active customer.",
    cancelledNotEditableHint:
      "Enter a new sales invoice if the sale still needs recording.",
    cancelReasonPlaceholder: "e.g. Entered against the wrong customer",
    cancelEffect:
      "The stock goes back into the location and the customer no longer owes the total. A payment taken at the sale is cancelled too; refused if it was already handed over.",
  },
};

/** Same screens, kind non_vat: its own permissions, path and print default. */
export const NON_VAT_INVOICE_CONFIG: VoucherConfig = {
  ...SALES_INVOICE_CONFIG,
  basePath: NON_VAT_INVOICES_PATH,
  printType: "nonVatInvoice",
  title: "Non-VAT Invoices",
  description:
    "Sales without VAT: stock out of a location, owed or paid. Prints with no company details.",
  singular: "Non-VAT Invoice",
  noun: "non-VAT invoice",
  Noun: "Non-VAT Invoice",
  nounPlural: "non-VAT invoices",
  NounPlural: "Non-VAT Invoices",
  permissionPrefix: "non-vat-invoices",
  copy: {
    ...SALES_INVOICE_CONFIG.copy,
    totalLabel: "Total",
    createButton: "New Non-VAT Invoice",
    cancelledNotEditableHint:
      "Enter a new non-VAT invoice if the sale still needs recording.",
  },
};

export function invoiceConfig(kind: InvoiceKind): VoucherConfig {
  return kind === "non_vat" ? NON_VAT_INVOICE_CONFIG : SALES_INVOICE_CONFIG;
}
