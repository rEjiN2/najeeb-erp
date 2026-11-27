"use server";

import { apiSend } from "@/lib/api";
import type { MutationResult } from "@/lib/mutation";
import { runMutation } from "@/lib/run-mutation";

import { BUNDLE_MASTERS_PATH } from "./constants";
import type { BundleMaster, BundleMasterInput } from "./types";

// Server Actions are public endpoints: the backend checks bundles:manage and
// validates every field and part. Its messages are passed through.

const OPTIONS = {
  returnTo: BUNDLE_MASTERS_PATH,
  forbiddenMessage: "You don't have permission to manage bundles.",
};

const describe = (bundle: BundleMaster) =>
  `Bundle ${bundle.code} ${bundle.name}`;

function toBody(input: BundleMasterInput) {
  return {
    name: input.name.trim(),
    productGroupId: input.productGroupId,
    unitId: input.unitId,
    salePrice: input.salePrice,
    vatRate: input.vatRate,
    parts: input.parts,
    defaultExtraCostPerUnit: input.defaultExtraCostPerUnit,
  };
}

export async function createBundleMaster(
  input: BundleMasterInput,
): Promise<MutationResult> {
  const barcode = input.barcode.trim();
  return runMutation(
    apiSend<BundleMaster>("POST", "/bundle-masters", {
      ...toBody(input),
      ...(barcode ? { barcode } : {}),
      status: input.status,
    }),
    {
      ...OPTIONS,
      successMessage: (saved) => `${describe(saved)} added`,
      getId: (saved) => saved.id,
    },
  );
}

/** Replaces the product fields and the parts; status has its own route. */
export async function updateBundleMaster(
  id: string,
  input: BundleMasterInput,
): Promise<MutationResult> {
  return runMutation(
    apiSend<BundleMaster>("PUT", `/bundle-masters/${encodeURIComponent(id)}`, {
      ...toBody(input),
      barcode: input.barcode.trim() || null,
    }),
    {
      ...OPTIONS,
      successMessage: (saved) => `${describe(saved)} updated`,
      getId: (saved) => saved.id,
    },
  );
}

export async function setBundleMasterStatus(
  id: string,
  status: BundleMasterInput["status"],
): Promise<MutationResult> {
  return runMutation(
    apiSend<BundleMaster>(
      "PATCH",
      `/bundle-masters/${encodeURIComponent(id)}/status`,
      { status },
    ),
    {
      ...OPTIONS,
      successMessage: (saved) =>
        `${describe(saved)} ${status === "inactive" ? "deactivated" : "reactivated"}`,
    },
  );
}
