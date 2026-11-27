import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { MasterPageHeader } from "@/components/master/master-page-header";
import { MasterLoadError } from "@/components/master/master-states";
import {
  canManageBundles,
  getBundleMasters,
  parseBundleMasterFilters,
} from "@/features/bundle-masters/api";
import { BundleMastersPage } from "@/features/bundle-masters/bundle-masters-page";
import {
  BUNDLE_MASTERS_DESCRIPTION,
  BUNDLE_MASTERS_PATH,
  BUNDLE_MASTERS_TITLE,
} from "@/features/bundle-masters/constants";
import { getProductGroups } from "@/features/product-groups/api";
import { getUnits } from "@/features/units/api";

export const metadata: Metadata = {
  title: "Bundles | ALA Dates",
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseBundleMasterFilters(await searchParams);
  const [bundles, groups, units, canManage] = await Promise.all([
    getBundleMasters(filters),
    getProductGroups(),
    getUnits(),
    canManageBundles(),
  ]);

  const failure = [bundles, groups, units].find((result) => !result.ok);
  if (failure && !failure.ok) {
    if (failure.reason === "unauthorized") {
      redirect(`/login?${new URLSearchParams({ from: BUNDLE_MASTERS_PATH })}`);
    }
    return (
      <div className="space-y-6">
        <MasterPageHeader
          title={BUNDLE_MASTERS_TITLE}
          description={BUNDLE_MASTERS_DESCRIPTION}
        />
        <MasterLoadError
          reason={failure.reason}
          subject="bundles"
          status={failure.status}
          messages={failure.messages}
        />
      </div>
    );
  }

  return (
    <BundleMastersPage
      page={
        bundles.ok
          ? bundles.data
          : { items: [], total: 0, page: 1, pageSize: 20 }
      }
      filters={filters}
      groups={groups.ok ? groups.data : []}
      units={units.ok ? units.data : []}
      canManage={canManage}
    />
  );
}
