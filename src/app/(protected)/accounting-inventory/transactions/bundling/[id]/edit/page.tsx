import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { VoucherToolbar } from "@/components/voucher/voucher-toolbar";
import { PERMISSIONS } from "@/features/auth/permissions";
import { hasPermission, isOwnScope } from "@/features/auth/session";
import { BundleTestForm } from "@/features/bundle-test/bundle-test-form";
import { getBundling } from "@/features/bundling/api";
import {
  BUNDLING_CONFIG,
  BUNDLING_PATH,
  bundlingPath,
} from "@/features/bundling/constants";
import { getVisibleStockLocations } from "@/features/stock/api";
import { getVoucherAccess } from "@/features/vouchers/access";
import { LoadFailure } from "@/features/vouchers/load-failure";
import { isMissing } from "@/features/vouchers/routes";
import { ManageForbidden } from "@/features/vouchers/voucher-states";
import { uaeToday } from "@/lib/datetime";

export const metadata: Metadata = {
  title: "Edit Bundling | ALA Dates",
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const title = "Edit Bundling";
  if (!(await getVoucherAccess(BUNDLING_CONFIG)).canEdit) {
    return (
      <ManageForbidden config={BUNDLING_CONFIG} title={title} action="edit" />
    );
  }
  const [result, locations, scoped, canManage, canViewCost] = await Promise.all(
    [
      getBundling(id),
      getVisibleStockLocations(),
      isOwnScope(),
      hasPermission(PERMISSIONS.BUNDLES_MANAGE),
      hasPermission(PERMISSIONS.PRODUCTS_VIEW_COST),
    ],
  );
  const header = (
    <VoucherToolbar
      title={title}
      back={{ href: BUNDLING_PATH, label: "Bundling" }}
    />
  );
  if (!result.ok) {
    if (isMissing(result)) notFound();
    return (
      <LoadFailure
        failure={result}
        returnTo={`${bundlingPath(id)}/edit`}
        subject="this bundling"
        header={header}
      />
    );
  }
  if (!locations.ok) {
    return (
      <LoadFailure
        failure={locations}
        returnTo={`${bundlingPath(id)}/edit`}
        subject="locations"
        header={header}
      />
    );
  }
  const { detail } = result.data;
  if (detail.status === "cancelled") redirect(bundlingPath(id));
  return (
    <BundleTestForm
      today={uaeToday()}
      locations={locations.data}
      lockLocation={scoped && locations.data.length === 1}
      canManageBundles={canManage}
      canViewCost={canViewCost}
      editing={{
        id: detail.id,
        voucherNo: detail.voucherNo,
        mode: detail.mode,
        product: detail.bundleProduct,
        date: detail.date,
        locationId: detail.location.id,
        qty: detail.qty,
        parts: detail.recipeSnapshot.components.map((part) => ({
          productId: part.productId,
          code: part.productCode,
          name: part.productName,
          qty: part.qty,
        })),
        extraCostPerUnit: detail.recipeSnapshot.extraCostPerUnit,
        extraCosts: detail.extraCosts ?? [],
        remarks: detail.remarks ?? "",
      }}
    />
  );
}
