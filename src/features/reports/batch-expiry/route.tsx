import "server-only";

import { ShieldX } from "lucide-react";
import { redirect } from "next/navigation";

import { MasterLoadError } from "@/components/master/master-states";
import { StatePanel } from "@/components/master/state-panel";
import { PERMISSIONS } from "@/features/auth/permissions";
import { hasPermission } from "@/features/auth/session";
import { getProductRef } from "@/features/stock/api";
import { apiGet } from "@/lib/api";

import { BatchExpiryView } from "./batch-expiry-page";
import { BatchExpiryHeading } from "./heading";
import {
  BATCH_EXPIRY_PATH,
  parseBatchExpiryFilters,
  toBatchExpirySearch,
  type BatchExpiryReport,
} from "./types";

export async function BatchExpiryRoute({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  if (!(await hasPermission(PERMISSIONS.REPORTS_ACCOUNTING))) {
    return (
      <div className="space-y-6">
        <BatchExpiryHeading />
        <StatePanel icon={ShieldX} title="You don't have permission">
          This report needs the &ldquo;reports:accounting&rdquo; permission. Ask
          an administrator for access.
        </StatePanel>
      </div>
    );
  }
  const filters = parseBatchExpiryFilters(searchParams);
  const returnTo = `${BATCH_EXPIRY_PATH}${toBatchExpirySearch(filters)}`;
  const query = new URLSearchParams();
  if (filters.productId) query.set("productId", filters.productId);
  if (filters.daysAhead) query.set("daysAhead", filters.daysAhead);
  if (filters.asOf) query.set("asOf", filters.asOf);
  const [report, product] = await Promise.all([
    apiGet<BatchExpiryReport>(`/reports/batch-expiry?${query}`),
    filters.productId ? getProductRef(filters.productId) : null,
  ]);
  if (!report.ok || (product && !product.ok)) {
    const failure = !report.ok
      ? report
      : (product as typeof report & { ok: false });
    if (failure.reason === "unauthorized") {
      redirect(`/login?${new URLSearchParams({ from: returnTo })}`);
    }
    return (
      <div className="space-y-6">
        <BatchExpiryHeading />
        <MasterLoadError
          reason={failure.reason}
          subject="the report"
          status={failure.status}
          messages={failure.messages}
        />
      </div>
    );
  }
  return (
    <BatchExpiryView
      filters={filters}
      report={report.data}
      product={product?.ok ? product.data : null}
    />
  );
}
