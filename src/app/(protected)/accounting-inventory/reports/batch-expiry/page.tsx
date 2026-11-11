import type { Metadata } from "next";

import { BatchExpiryRoute } from "@/features/reports/batch-expiry/route";

export const metadata: Metadata = {
  title: "Batch Expiry | ALA Dates",
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <BatchExpiryRoute searchParams={await searchParams} />;
}
