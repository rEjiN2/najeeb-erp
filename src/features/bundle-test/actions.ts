"use server";

import { bundlingPath } from "@/features/bundling/constants";
import type { ComposeSaved } from "@/features/bundling/types";
import type { StockSummaryPage } from "@/features/stock/types";
import { apiGet, apiSend } from "@/lib/api";
import type { MutationResult } from "@/lib/mutation";
import { runMutation } from "@/lib/run-mutation";

import { BUNDLE_TEST_PATH } from "./constants";
import type { BundleTestPreview, ExtraCost, PreviewInput } from "./types";

// Server Actions are public endpoints: the backend checks bundling and
// bundles:manage permissions and every rule (stock, location access).

const FORBIDDEN = "You don't have permission to do that with bundling.";

type Parts = { productId: string; qtyPerBundle: number }[];

/** POST /bundlings/preview. For a bundle master the master's recipe is the
 * base: parts sent override its quantities or add extras. */
export async function previewBundleTest(
  input: PreviewInput,
): Promise<
  { ok: true; data: BundleTestPreview } | { ok: false; messages: string[] }
> {
  const result = await apiSend<BundleTestPreview>(
    "POST",
    "/bundlings/preview",
    {
      ...input,
    },
  );
  if (result.ok) return { ok: true, data: result.data };
  return {
    ok: false,
    messages:
      result.reason === "forbidden"
        ? [FORBIDDEN]
        : result.reason === "error" && result.messages.length > 0
          ? result.messages
          : ["Couldn't check the parts. Try again in a moment."],
  };
}

/** The product's quantity at a location, from the stock summary; null when it
 * can't be read (e.g. no stock:read). */
export async function getStockAt(
  code: string,
  productId: string,
  locationId: string,
): Promise<number | null> {
  const query = new URLSearchParams({ q: code, locationId, pageSize: "50" });
  const result = await apiGet<StockSummaryPage>(`/stock/summary?${query}`);
  if (!result.ok) return null;
  const row = result.data.items.find((item) => item.productId === productId);
  return (
    row?.byLocation.find((entry) => entry.locationId === locationId)?.qty ?? 0
  );
}

/** POST /bundlings/compose. Bundle: parts and extra costs as on screen;
 * saveRecipe also writes the parts back to the bundle master (bundles:manage).
 * Unbundle: the saved recipe is used, no parts or costs. */
export async function packBundleTest(input: {
  mode: "bundle" | "unbundle";
  productId: string;
  locationId: string;
  date: string;
  qty: number;
  parts: Parts;
  extraCostPerUnit: number;
  extraCosts: ExtraCost[];
  saveRecipe: boolean;
  remarks: string;
}): Promise<MutationResult<ComposeSaved>> {
  const remarks = input.remarks.trim();
  const bundle = input.mode === "bundle";
  return runMutation(
    apiSend<ComposeSaved>("POST", "/bundlings/compose", {
      mode: input.mode,
      locationId: input.locationId,
      date: input.date,
      qty: input.qty,
      product: { id: input.productId },
      ...(bundle
        ? {
            parts: input.parts,
            extraCostPerUnit: input.extraCostPerUnit,
            extraCosts: input.extraCosts,
            saveRecipe: input.saveRecipe,
          }
        : {}),
      ...(remarks ? { remarks } : {}),
    }),
    {
      returnTo: BUNDLE_TEST_PATH,
      forbiddenMessage: FORBIDDEN,
      select: (saved) => ({
        product: saved.product,
        bundling: saved.bundling,
      }),
    },
  );
}

/** PUT /bundlings/:id: reverses the old posting and reposts under the same
 * number. Omitted fields stay as they are. */
export async function editBundleTest(
  id: string,
  input: {
    date: string;
    locationId: string;
    qty: number;
    remarks: string;
    parts?: Parts;
    extraCostPerUnit?: number;
    extraCosts?: ExtraCost[];
  },
): Promise<MutationResult> {
  return runMutation(
    apiSend<{ id: string; voucherNo: string }>(
      "PUT",
      `/bundlings/${encodeURIComponent(id)}`,
      { ...input, remarks: input.remarks.trim() },
    ),
    {
      returnTo: bundlingPath(id),
      forbiddenMessage: FORBIDDEN,
      successMessage: (saved) => `Bundling ${saved.voucherNo} updated`,
      getId: (saved) => saved.id,
    },
  );
}
