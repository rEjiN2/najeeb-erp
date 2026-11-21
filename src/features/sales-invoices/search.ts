import type { SearchableSelectOption } from "@/components/shared/searchable-select";
import {
  toProductOption,
  type ProductOption,
} from "@/features/stock/product-search";
import { formatQty } from "@/features/stock/constants";
import type { ProductLookupItem } from "@/features/stock/types";
import { browserApi } from "@/lib/browser-api";
import { formatAmount } from "@/lib/format";

/** Active customers by name or code (GET /parties/lookup?kind=customer).
 * The balance comes only with balances:view; scoped users see name and code. */
export async function searchCustomers(query: string, signal: AbortSignal) {
  const params = new URLSearchParams({ kind: "customer", limit: "30" });
  if (query) params.set("q", query.slice(0, 100));
  const result = await browserApi<
    { id: string; code: string; name: string; balance?: number }[]
  >(`/parties/lookup?${params}`, { signal });
  if (!result.ok) return result;
  return {
    ok: true as const,
    data: result.data.map((party): SearchableSelectOption => ({
      value: party.id,
      label: party.name,
      description:
        party.balance !== undefined
          ? `${party.code} · AED ${formatAmount(party.balance)}`
          : party.code,
    })),
  };
}

export interface SaleProductOption extends ProductOption {
  salePrice: number;
  vatRate: number;
  availableQty: number;
}

type SaleLookupItem = ProductLookupItem & {
  salePrice: number;
  vatRate: number;
  availableQty?: number;
};

/** Products with stock at the location, with their sale price, VAT and
 * on-hand quantity (GET /products/lookup?for=sales&locationId=). */
export async function searchSaleProducts(
  locationId: string,
  query: string,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({
    for: "sales",
    locationId,
    limit: "30",
  });
  if (query) params.set("q", query.slice(0, 100));
  const result = await browserApi<SaleLookupItem[]>(
    `/products/lookup?${params}`,
    { signal },
  );
  if (!result.ok) return result;
  return {
    ok: true as const,
    data: result.data.map((product): SaleProductOption => {
      const option = toProductOption(product);
      const availableQty = product.availableQty ?? 0;
      return {
        ...option,
        description: `${option.code} · Available: ${formatQty(availableQty)}${option.unit ? ` ${option.unit}` : ""}`,
        salePrice: product.salePrice,
        vatRate: product.vatRate,
        availableQty,
      };
    }),
  };
}

/** On hand at the location for one line's product; null when unknown. */
export async function availableAt(
  locationId: string,
  productId: string,
  code: string,
): Promise<number | null> {
  const params = new URLSearchParams({
    for: "sales",
    locationId,
    limit: "5",
    q: code,
  });
  const result = await browserApi<SaleLookupItem[]>(
    `/products/lookup?${params}`,
  );
  if (!result.ok) return null;
  return result.data.find((p) => p.id === productId)?.availableQty ?? 0;
}
