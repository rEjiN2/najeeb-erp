import type { Metadata } from "next";

import { StockTransferListRoute } from "@/features/stock-transfers/routes";

export const metadata: Metadata = {
  title: "Stock Transfers | ALA Dates",
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <StockTransferListRoute searchParams={await searchParams} />;
}
