import type { BundlingMode } from "@/features/bundling/constants";

// Backend: POST /bundlings/preview (bundling.service.ts preview) and
// PUT /bundlings/:id (EditBundlingDto). Cost fields need products:view-cost.

export const EXTRA_COST_TYPES = ["Labour", "Transport", "Other"] as const;
export type ExtraCostType = (typeof EXTRA_COST_TYPES)[number];

export interface ExtraCost {
  label: string;
  amount: number;
}

export interface BundleTestPreview {
  parts: {
    productId: string;
    productName: string | null;
    required: number;
    onHandBefore: number;
    onHandAfter: number;
    short: number;
  }[];
  maxBundles: number;
  partsCost?: number;
  extraCostTotal?: number;
  totalCost?: number;
  costPerBundle?: number;
  suggestedPrice?: number;
  expectedProfitPerBundle?: number;
  expectedProfitTotal?: number;
}

export interface PreviewInput {
  /** Omit when editing a saved bundling (its own parts apply, no master). */
  productId?: string;
  locationId: string;
  qty: number;
  parts: { productId: string; qtyPerBundle: number }[];
  extraCostPerUnit?: number;
  extraCosts: ExtraCost[];
  marginPercent?: number;
}

/** A saved bundling as the edit form needs it. */
export interface EditingBundling {
  id: string;
  voucherNo: string;
  mode: BundlingMode;
  product: { id: string; code: string | null; name: string | null };
  date: string;
  locationId: string;
  qty: number;
  parts: {
    productId: string;
    code: string | null;
    name: string | null;
    qty: number;
  }[];
  /** Only with products:view-cost. */
  extraCostPerUnit?: number;
  extraCosts: ExtraCost[];
  remarks: string;
}
