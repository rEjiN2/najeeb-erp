import { toProductOption } from "@/features/stock/product-search";
import type { ProductLookupItem } from "@/features/stock/types";
import { browserApi } from "@/lib/browser-api";

/** Every active stock product that is not a bundle, with or without stock
 * (GET /products leaves bundles out by default). Name, code or barcode. */
export async function searchPartProducts(query: string, signal: AbortSignal) {
  const params = new URLSearchParams({
    limit: "30",
    type: "stock",
    status: "active",
  });
  if (query) params.set("q", query.slice(0, 100));
  const result = await browserApi<{ items: ProductLookupItem[] }>(
    `/products?${params}`,
    { signal },
  );
  if (!result.ok) return result;
  return { ok: true as const, data: result.data.items.map(toProductOption) };
}
