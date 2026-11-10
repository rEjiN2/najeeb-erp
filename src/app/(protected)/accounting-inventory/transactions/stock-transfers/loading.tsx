import { STOCK_TRANSFER_CONFIG } from "@/features/stock-transfers/constants";
import { VoucherListSkeleton } from "@/features/vouchers/voucher-states";

export default function Loading() {
  return <VoucherListSkeleton config={STOCK_TRANSFER_CONFIG} />;
}
