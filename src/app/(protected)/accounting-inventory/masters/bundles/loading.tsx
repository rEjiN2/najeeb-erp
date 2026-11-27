import { MasterPageHeader } from "@/components/master/master-page-header";
import { MasterTableSkeleton } from "@/components/master/master-states";
import {
  BUNDLE_MASTERS_DESCRIPTION,
  BUNDLE_MASTERS_TITLE,
} from "@/features/bundle-masters/constants";

export default function Loading() {
  return (
    <div className="space-y-6">
      <MasterPageHeader
        title={BUNDLE_MASTERS_TITLE}
        description={BUNDLE_MASTERS_DESCRIPTION}
      />
      <MasterTableSkeleton />
    </div>
  );
}
