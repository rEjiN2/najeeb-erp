import type { VoucherConfig } from "@/features/vouchers/config";

export const STOCK_TRANSFERS_PATH =
  "/accounting-inventory/transactions/stock-transfers";
export const STOCK_TRANSFERS_PAGE_SIZE = 20;

/** Audit and comments entity type (backend STOCK_TRANSFER_ENTITY_TYPE). */
export const STOCK_TRANSFER_ENTITY_TYPE = "stock-transfer";

/** In transit longer than this is highlighted. */
export const IN_TRANSIT_WARN_DAYS = 2;

export function stockTransferPath(id: string): string {
  return `${STOCK_TRANSFERS_PATH}/${encodeURIComponent(id)}`;
}

/** Backend PendingReceiptStatus. */
export type StockTransferStatus = "in_transit" | "received" | "cancelled";

export const STOCK_TRANSFER_STATUS_LABELS: Record<StockTransferStatus, string> =
  {
    in_transit: "In transit",
    received: "Received",
    cancelled: "Cancelled",
  };

/** "to-receive" is in-transit transfers waiting at the user's locations. */
export type StockTransferTab = StockTransferStatus | "to-receive";

export const STOCK_TRANSFER_TABS: { value: StockTransferTab; label: string }[] =
  [
    { value: "in_transit", label: "In Transit" },
    { value: "to-receive", label: "To Receive" },
    { value: "received", label: "Received" },
    { value: "cancelled", label: "Cancelled" },
  ];

/** Lets the shared cancel dialog and PDF hook serve transfers; the list,
 * form and view are this feature's own. */
export const STOCK_TRANSFER_CONFIG: VoucherConfig = {
  basePath: STOCK_TRANSFERS_PATH,
  pdfApiBase: "/api/stock-transfers",
  pdfFilename: "stock-transfer.pdf",
  entityType: STOCK_TRANSFER_ENTITY_TYPE,
  title: "Stock Transfers",
  description:
    "Send stock from one location to another, then receive it at the destination.",
  singular: "Stock Transfer",
  noun: "stock transfer",
  Noun: "Stock Transfer",
  nounPlural: "stock transfers",
  NounPlural: "Stock Transfers",
  permissionPrefix: "stock-transfers",
  collectorFor: "receipt",
  lineAccountTypes: [],
  showPaymentDetails: false,
  addPartyKind: "customer",
  copy: {
    headerLabel: "From",
    headerFilterAny: "",
    counterpartyLabel: "Product",
    collectorLabel: "Sent By",
    totalLabel: "",
    createButton: "New Transfer",
    firstCreateButton: "Send stock",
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
    inactivePartyHint: "",
    cancelledNotEditableHint: "",
    cancelReasonPlaceholder: "e.g. Sent to the wrong van",
    cancelEffect:
      "The stock goes back to the source location. Only transfers still in transit can be cancelled.",
  },
};
