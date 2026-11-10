import type { Metadata } from "next";

import { StockTransferReceiveRoute } from "@/features/stock-transfers/routes";

export const metadata: Metadata = {
  title: "Receive Stock Transfer | ALA Dates",
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <StockTransferReceiveRoute id={(await params).id} />;
}
