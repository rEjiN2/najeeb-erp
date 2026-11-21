import "server-only";

import { apiGet, type ApiResult } from "@/lib/api";
import { flattenTreeNodes } from "@/lib/tree";

import type { ProductGroup, ProductGroupTreeNode } from "./types";

/** Whole product-group forest from GET /product-groups/tree, flattened to
 * the id/parentId list the master table and "Under" picker work from. The
 * tree has no unit settings, so they come from GET /product-groups (the
 * documents); if that fails the groups just show no unit rules. */
export async function getProductGroups(): Promise<ApiResult<ProductGroup[]>> {
  const [result, docs] = await Promise.all([
    apiGet<ProductGroupTreeNode[]>("/product-groups/tree"),
    apiGet<
      {
        _id: string;
        defaultUnitId?: string | null;
        allowedUnitIds?: string[];
      }[]
    >("/product-groups"),
  ]);
  if (!result.ok) return result;
  const units = new Map(docs.ok ? docs.data.map((doc) => [doc._id, doc]) : []);

  return {
    ok: true,
    data: flattenTreeNodes(result.data, ({ id, code, name, parentId }) => ({
      id,
      code,
      name,
      parentId,
      defaultUnitId: units.get(id)?.defaultUnitId ?? null,
      allowedUnitIds: units.get(id)?.allowedUnitIds ?? [],
    })),
  };
}
