import type { Metadata } from "next";

import { VoucherToolbar } from "@/components/voucher/voucher-toolbar";
import { PERMISSIONS } from "@/features/auth/permissions";
import { hasPermission, isOwnScope } from "@/features/auth/session";
import { BundleTestForm } from "@/features/bundle-test/bundle-test-form";
import { BUNDLING_CONFIG, BUNDLING_PATH } from "@/features/bundling/constants";
import { getVisibleStockLocations } from "@/features/stock/api";
import { getVoucherAccess } from "@/features/vouchers/access";
import { LoadFailure } from "@/features/vouchers/load-failure";
import { ManageForbidden } from "@/features/vouchers/voucher-states";
import { BUNDLE_TEST_PATH } from "@/features/bundle-test/constants";
import { uaeToday } from "@/lib/datetime";

export const metadata: Metadata = {
  title: "Bundle Test | ALA Dates",
};

export default async function Page() {
  const title = "Bundle Test";
  if (!(await getVoucherAccess(BUNDLING_CONFIG)).canCreate) {
    return (
      <ManageForbidden config={BUNDLING_CONFIG} title={title} action="create" />
    );
  }
  const [locations, scoped, canManage, canViewCost] = await Promise.all([
    getVisibleStockLocations(),
    isOwnScope(),
    hasPermission(PERMISSIONS.BUNDLES_MANAGE),
    hasPermission(PERMISSIONS.PRODUCTS_VIEW_COST),
  ]);
  if (!locations.ok) {
    return (
      <LoadFailure
        failure={locations}
        returnTo={BUNDLE_TEST_PATH}
        subject="locations"
        header={
          <VoucherToolbar
            title={title}
            back={{ href: BUNDLING_PATH, label: "Bundling" }}
          />
        }
      />
    );
  }
  return (
    <BundleTestForm
      today={uaeToday()}
      locations={locations.data}
      lockLocation={scoped && locations.data.length === 1}
      canManageBundles={canManage}
      canViewCost={canViewCost}
    />
  );
}
