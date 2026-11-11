import "server-only";

import { getServerSession } from "@/features/auth/session";
import { getLocations } from "@/features/locations/api";
import { getLocationPaths } from "@/features/locations/paths";
import { STOCK_LOCATION_TYPES } from "@/features/locations/types";
import { getProductRef } from "@/features/stock/api";
import { resolveDateRange } from "@/features/vouchers/filters";
import type { UserRef } from "@/features/vouchers/types";
import { apiGet, type ApiResult } from "@/lib/api";
import { uaeToday } from "@/lib/datetime";

import {
  IN_TRANSIT_WARN_DAYS,
  STOCK_TRANSFERS_PAGE_SIZE,
  type StockTransferStatus,
} from "./constants";
import type {
  StockTransferDetail,
  StockTransferFilters,
  StockTransferPage,
  StockTransferRow,
  TransferLocation,
} from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** In transit for longer than the warning period, counted from when it was sent. */
function isOverdue(
  status: StockTransferStatus,
  sentAt: string | null,
  date: string,
): boolean {
  if (status !== "in_transit") return false;
  const since = Date.parse(sentAt ?? date);
  return (
    Number.isFinite(since) && Date.now() - since > IN_TRANSIT_WARN_DAYS * DAY_MS
  );
}

/** Location id → full path; empty when the tree couldn't be loaded. */
async function locationPaths(): Promise<Map<string, string>> {
  const locations = await getLocations();
  return locations.ok ? getLocationPaths(locations.data) : new Map();
}

/** GET /stock-transfers — only the query keys its DTO declares. */
export async function getStockTransfers(
  filters: StockTransferFilters,
): Promise<ApiResult<StockTransferPage>> {
  const query = new URLSearchParams({
    page: String(filters.page),
    pageSize: String(STOCK_TRANSFERS_PAGE_SIZE),
    status: filters.tab === "to-receive" ? "in_transit" : filters.tab,
  });
  if (filters.tab === "to-receive") query.set("receivableByMe", "true");
  const { dateFrom, dateTo } = resolveDateRange(filters, uaeToday());
  if (dateFrom) query.set("dateFrom", dateFrom);
  if (dateTo) query.set("dateTo", dateTo);
  if (filters.fromLocationId)
    query.set("fromLocationId", filters.fromLocationId);
  if (filters.toLocationId) query.set("toLocationId", filters.toLocationId);
  if (filters.productId) query.set("productId", filters.productId);

  const [result, paths] = await Promise.all([
    apiGet<
      Omit<StockTransferPage, "items"> & {
        items: Omit<StockTransferRow, "overdue">[];
      }
    >(`/stock-transfers?${query}`),
    locationPaths(),
  ]);
  if (!result.ok) return result;
  const place = (ref: { id: string; name: string | null }) => ({
    id: ref.id,
    name: paths.get(ref.id) ?? ref.name,
  });
  return {
    ok: true,
    data: {
      ...result.data,
      items: result.data.items.map((row) => ({
        ...row,
        from: place(row.from),
        to: place(row.to),
        overdue: isOverdue(row.status, row.sentAt, row.date),
      })),
    },
  };
}

/** The raw record GET /stock-transfers/:id returns (no joins, `_id`). */
interface RawTransfer {
  _id: string;
  voucherNo: string;
  date: string;
  fromLocationId: string;
  toLocationId: string;
  comments?: string;
  lines: { productId: string; qty: number; receivedQty: number | null }[];
  totalQty: number;
  status: StockTransferStatus;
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
}

/** GET /stock-transfers/:id, with product and location names resolved here. */
export async function getStockTransfer(
  id: string,
): Promise<ApiResult<StockTransferDetail>> {
  const [result, paths] = await Promise.all([
    apiGet<RawTransfer>(`/stock-transfers/${encodeURIComponent(id)}`),
    locationPaths(),
  ]);
  if (!result.ok) return result;
  const raw = result.data;
  const products = await Promise.all(
    raw.lines.map((line) => getProductRef(line.productId)),
  );
  const place = (locationId: string) => ({
    id: locationId,
    name: paths.get(locationId) ?? null,
  });
  return {
    ok: true,
    data: {
      id: raw._id,
      voucherNo: raw.voucherNo,
      date: raw.date,
      from: place(raw.fromLocationId),
      to: place(raw.toLocationId),
      comments: raw.comments ?? null,
      status: raw.status,
      lines: raw.lines.map((line, index) => {
        const product = products[index];
        const ref = product?.ok ? product.data : null;
        return {
          productId: line.productId,
          code: ref?.code ?? null,
          name: ref?.name ?? null,
          unit: ref?.unit?.symbol ?? null,
          qty: line.qty,
          receivedQty: line.receivedQty,
        };
      }),
      totalQty: raw.totalQty,
      sentBy: raw.sentBy,
      sentAt: raw.sentAt,
      receivedBy: raw.receivedBy,
      receivedAt: raw.receivedAt,
      shortfallReason: raw.shortfallReason,
      updatedBy: raw.updatedBy,
      updatedAt: raw.updatedAt,
      cancelledBy: raw.cancelledBy,
      cancelledAt: raw.cancelledAt,
      cancelReason: raw.cancelReason,
      overdue: isOverdue(raw.status, raw.sentAt, raw.date),
    },
  };
}

/** GET /stock-transfers/to-receive-count: waiting at the user's locations. */
export function getToReceiveCount(): Promise<ApiResult<{ count: number }>> {
  return apiGet<{ count: number }>("/stock-transfers/to-receive-count");
}

/**
 * Active warehouses, stores and vans with their paths. `from` is what the
 * user may send from: every one, or only their own for an "own"-scoped user
 * (the backend refuses the rest). `to` is every one.
 */
export async function getTransferLocations(): Promise<
  ApiResult<{ from: TransferLocation[]; to: TransferLocation[] }>
> {
  const [locations, session] = await Promise.all([
    getLocations(),
    getServerSession(),
  ]);
  if (!locations.ok) return locations;
  const paths = getLocationPaths(locations.data);
  const to = locations.data
    .filter(
      (location) =>
        location.status === "active" &&
        STOCK_LOCATION_TYPES.includes(location.type),
    )
    .map((location) => ({
      id: location.id,
      code: location.code,
      name: location.name,
      path: paths.get(location.id) ?? location.name,
      type: location.type as TransferLocation["type"],
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
  const allowed =
    session?.user.dataScope === "own"
      ? (session.user.allowedLocationIds ?? [])
      : null;
  return {
    ok: true,
    data: {
      from: allowed
        ? to.filter((location) => allowed.includes(location.id))
        : to,
      to,
    },
  };
}
