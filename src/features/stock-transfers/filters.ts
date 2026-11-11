import { parseDateRange } from "@/features/vouchers/filters";

import { STOCK_TRANSFER_TABS } from "./constants";
import type { StockTransferFilters } from "./types";

// The list's view lives in the URL. Transfers are short-lived: all time.

type SearchParams = Record<string, string | string[] | undefined>;

const ID = /^[a-f\d]{24}$/i;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function parseStockTransferFilters(
  params: SearchParams,
): StockTransferFilters {
  const tab = first(params.tab);
  const source = first(params.source);
  const dest = first(params.dest);
  const product = first(params.product);
  const page = Number.parseInt(first(params.page), 10);
  return {
    ...parseDateRange(params, "all"),
    tab:
      STOCK_TRANSFER_TABS.find((t) => t.value === tab)?.value ?? "in_transit",
    fromLocationId: ID.test(source) ? source : "",
    toLocationId: ID.test(dest) ? dest : "",
    productId: ID.test(product) ? product : "",
    productName: ID.test(product) ? first(params.pn).slice(0, 100) : "",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

export function toStockTransferSearch(filters: StockTransferFilters): string {
  const params = new URLSearchParams();
  if (filters.tab !== "in_transit") params.set("tab", filters.tab);
  if (filters.range !== "all") params.set("range", filters.range);
  if (filters.range === "custom") {
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
  }
  if (filters.fromLocationId) params.set("source", filters.fromLocationId);
  if (filters.toLocationId) params.set("dest", filters.toLocationId);
  if (filters.productId) {
    params.set("product", filters.productId);
    if (filters.productName) params.set("pn", filters.productName);
  }
  if (filters.page > 1) params.set("page", String(filters.page));
  const search = params.toString();
  return search ? `?${search}` : "";
}
