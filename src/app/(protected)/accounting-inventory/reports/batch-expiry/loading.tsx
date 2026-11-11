import { BatchExpiryHeading } from "@/features/reports/batch-expiry/heading";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-6">
      <BatchExpiryHeading />
      <div className="bg-muted h-16 animate-pulse rounded-lg" />
      <div className="bg-muted h-64 animate-pulse rounded-lg" />
    </div>
  );
}
