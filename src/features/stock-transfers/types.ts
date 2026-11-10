import type { DatePreset } from "@/features/vouchers/filters";
import type { UserRef } from "@/features/vouchers/types";

import type { StockTransferStatus, StockTransferTab } from "./constants";

// The backend's stock-transfer module (stock-transfer.service.ts,
// dto/stock-transfer.dto.ts). Dates arrive as ISO strings. Locations are
// shown by full path ("Branch > Warehouse > Van").

export interface PlaceRef {
  id: string;
  name: string | null;
}

/** GET /stock-transfers item. */
export interface StockTransferRow {
  id: string;
  voucherNo: string;
  date: string;
  from: PlaceRef;
  to: PlaceRef;
  lineCount: number;
  totalQty: number;
  status: StockTransferStatus;
  sentBy: UserRef | null;
  sentAt: string | null;
  receivedBy: UserRef | null;
  receivedAt: string | null;
  commentCount: number;
  /** In transit for more than IN_TRANSIT_WARN_DAYS (worked out on the server). */
  overdue: boolean;
}

export interface StockTransferPage {
  items: StockTransferRow[];
  page: number;
  pageSize: number;
  summary: { count: number };
}

export interface StockTransferFilters {
  tab: StockTransferTab;
  range: DatePreset;
  from: string;
  to: string;
  fromLocationId: string;
  toLocationId: string;
  productId: string;
  /** Only to label the product filter; not sent to the backend. */
  productName: string;
  page: number;
}

/** One line of the detail, with its product resolved. */
export interface StockTransferLine {
  productId: string;
  code: string | null;
  name: string | null;
  unit: string | null;
  qty: number;
  /** null while in transit. */
  receivedQty: number | null;
}

/** GET /stock-transfers/:id, normalised (the API returns the raw record). */
export interface StockTransferDetail {
  id: string;
  voucherNo: string;
  date: string;
  from: PlaceRef;
  to: PlaceRef;
  comments: string | null;
  status: StockTransferStatus;
  lines: StockTransferLine[];
  totalQty: number;
  sentBy: UserRef | null;
  sentAt: string | null;
  receivedBy: UserRef | null;
  receivedAt: string | null;
  shortfallReason: string | null;
  updatedBy: UserRef | null;
  updatedAt: string | null;
  cancelledBy: UserRef | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  overdue: boolean;
}

/** A stock location with its full path, for the pickers. */
export interface TransferLocation {
  id: string;
  code: string;
  name: string;
  path: string;
  type: "warehouse" | "store" | "van";
}

/** What the form saves. */
export interface StockTransferInput {
  date: string;
  fromLocationId: string;
  toLocationId: string;
  comments: string;
  lines: { productId: string; qty: number }[];
}
