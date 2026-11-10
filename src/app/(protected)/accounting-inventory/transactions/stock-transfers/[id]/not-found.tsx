import { STOCK_TRANSFER_CONFIG } from "@/features/stock-transfers/constants";
import { VoucherNotFound } from "@/features/vouchers/voucher-states";

export default function NotFound() {
  return <VoucherNotFound config={STOCK_TRANSFER_CONFIG} />;
}
