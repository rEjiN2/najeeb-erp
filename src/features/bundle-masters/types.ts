import type { ProductStatus } from "@/features/products/types";

// Mirrors the backend's bundle-master.service.ts (GET /bundle-masters) and
// dto/bundle-master.dto.ts.

export interface BundleMasterPart {
  productId: string;
  productCode: string | null;
  productName: string | null;
  qtyPerBundle: number;
}

export interface BundleMaster {
  id: string;
  code: string;
  name: string;
  productGroupId: string;
  unitId: string;
  salePrice: number;
  vatRate: number;
  barcode: string | null;
  status: ProductStatus;
  defaultExtraCostPerUnit: number;
  recipeVersion: number;
  parts: BundleMasterPart[];
}

export interface BundleMasterPage {
  items: BundleMaster[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BundleMasterFilters {
  q: string;
  status: ProductStatus | "all";
  page: number;
}

/** What the drawer submits. No code (backend-generated). */
export interface BundleMasterInput {
  name: string;
  productGroupId: string;
  unitId: string;
  salePrice: number;
  vatRate: number;
  barcode: string;
  status: ProductStatus;
  defaultExtraCostPerUnit: number;
  parts: { productId: string; qtyPerBundle: number }[];
}
