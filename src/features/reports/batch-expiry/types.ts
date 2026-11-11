// GET /reports/batch-expiry (batch-expiry.service.ts, dto/batch-expiry.dto.ts).

export interface BatchExpiryItem {
  product: { id: string; code: string | null; name: string | null };
  remaining: number;
  expiryDate: string;
  /** Negative once expired. */
  daysLeft: number;
  /** Only with products:view-cost. */
  unitCost?: number;
}

export interface BatchExpiryReport {
  asOf: string;
  items: BatchExpiryItem[];
}

export interface BatchExpiryFilters {
  productId: string;
  /** "" = every batch with an expiry. */
  daysAhead: string;
  /** YYYY-MM-DD; "" = today. */
  asOf: string;
}

export const BATCH_EXPIRY_PATH = "/accounting-inventory/reports/batch-expiry";
export const BATCH_EXPIRY_TITLE = "Batch Expiry";
export const BATCH_EXPIRY_DESCRIPTION =
  "Batches with stock left, soonest expiry first.";

export const DAYS_AHEAD_OPTIONS = [
  { value: "0", label: "Expired or expiring today" },
  { value: "30", label: "Within 30 days" },
  { value: "60", label: "Within 60 days" },
  { value: "90", label: "Within 90 days" },
];

type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export function parseBatchExpiryFilters(
  params: SearchParams,
): BatchExpiryFilters {
  const product = first(params.product);
  const days = first(params.days);
  const asOf = first(params.asOf);
  return {
    productId: /^[a-f\d]{24}$/i.test(product) ? product : "",
    daysAhead: /^\d{1,4}$/.test(days) ? days : "",
    asOf: /^\d{4}-\d{2}-\d{2}$/.test(asOf) ? asOf : "",
  };
}

export function toBatchExpirySearch(filters: BatchExpiryFilters): string {
  const params = new URLSearchParams();
  if (filters.productId) params.set("product", filters.productId);
  if (filters.daysAhead) params.set("days", filters.daysAhead);
  if (filters.asOf) params.set("asOf", filters.asOf);
  const search = params.toString();
  return search ? `?${search}` : "";
}
