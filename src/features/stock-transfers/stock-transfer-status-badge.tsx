import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import {
  IN_TRANSIT_WARN_DAYS,
  STOCK_TRANSFER_STATUS_LABELS,
  type StockTransferStatus,
} from "./constants";

const TONES: Record<StockTransferStatus, string> = {
  in_transit: "border-primary/40 text-primary",
  received: "border-success/30 text-success",
  cancelled: "border-destructive/30 text-destructive",
};

export function StockTransferStatusBadge({
  status,
  overdue = false,
}: {
  status: StockTransferStatus;
  overdue?: boolean;
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge variant="outline" className={cn(TONES[status])}>
        {STOCK_TRANSFER_STATUS_LABELS[status]}
      </Badge>
      {overdue ? (
        <Badge
          variant="outline"
          className="border-destructive/30 text-destructive"
        >
          Over {IN_TRANSIT_WARN_DAYS} days
        </Badge>
      ) : null}
    </span>
  );
}
