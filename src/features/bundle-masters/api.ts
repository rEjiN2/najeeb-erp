import "server-only";

import { PERMISSIONS } from "@/features/auth/permissions";
import { hasPermission } from "@/features/auth/session";
import { PRODUCT_STATUSES } from "@/features/products/types";
import { apiGet, type ApiResult } from "@/lib/api";

import { BUNDLE_MASTERS_PAGE_SIZE } from "./constants";
import type { BundleMasterFilters, BundleMasterPage } from "./types";

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function parseBundleMasterFilters(
  params: SearchParams,
): BundleMasterFilters {
  const status = first(params.status);
  const page = Number.parseInt(first(params.page), 10);
  return {
    q: first(params.q).trim().slice(0, 100),
    status: (PRODUCT_STATUSES as readonly string[]).includes(status)
      ? (status as BundleMasterFilters["status"])
      : "all",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** One page of GET /bundle-masters. */
export function getBundleMasters(
  filters: BundleMasterFilters,
): Promise<ApiResult<BundleMasterPage>> {
  const query = new URLSearchParams({
    page: String(filters.page),
    pageSize: String(BUNDLE_MASTERS_PAGE_SIZE),
  });
  if (filters.q) query.set("q", filters.q);
  if (filters.status !== "all") query.set("status", filters.status);
  return apiGet<BundleMasterPage>(`/bundle-masters?${query}`);
}

export function canManageBundles(): Promise<boolean> {
  return hasPermission(PERMISSIONS.BUNDLES_MANAGE);
}
