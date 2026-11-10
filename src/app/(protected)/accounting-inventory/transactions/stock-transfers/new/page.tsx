import type { Metadata } from "next";

import { StockTransferNewRoute } from "@/features/stock-transfers/routes";

export const metadata: Metadata = {
  title: "New Stock Transfer | ALA Dates",
};

export default function Page() {
  return <StockTransferNewRoute />;
}
