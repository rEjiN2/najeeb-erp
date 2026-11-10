import type { Metadata } from "next";

import { StockTransferDetailRoute } from "@/features/stock-transfers/routes";

export const metadata: Metadata = {
  title: "Stock Transfer | ALA Dates",
};

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return <StockTransferDetailRoute id={id} searchParams={query} />;
}
