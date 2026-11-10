import type { Metadata } from "next";

import { StockTransferEditRoute } from "@/features/stock-transfers/routes";

export const metadata: Metadata = {
  title: "Edit Stock Transfer | ALA Dates",
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <StockTransferEditRoute id={(await params).id} />;
}
