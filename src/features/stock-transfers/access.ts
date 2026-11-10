import type { StockTransferStatus } from "./constants";

/** What the UI offers. The backend checks each permission and rule again. */
export interface StockTransferAccess {
  canCreate: boolean;
  canReceive: boolean;
  canCancel: boolean;
  userId: string;
  isAdmin: boolean;
  /** "own"-scoped: sends only from, and receives only into, these locations. */
  scoped: boolean;
  locationIds: string[];
}

interface TransferLike {
  status: StockTransferStatus;
  to: { id: string };
  sentBy: { id: string } | null;
}

/** Scoped users receive only into their locations, never their own transfer. */
export function canReceiveTransfer(
  access: StockTransferAccess,
  transfer: TransferLike,
): boolean {
  if (transfer.status !== "in_transit" || !access.canReceive) return false;
  if (!access.scoped) return true;
  return (
    access.locationIds.includes(transfer.to.id) &&
    transfer.sentBy?.id !== access.userId
  );
}

/** Only the sender (or an administrator), while in transit. */
export function canEditTransfer(
  access: StockTransferAccess,
  transfer: TransferLike,
): boolean {
  return (
    transfer.status === "in_transit" &&
    access.canCreate &&
    (access.isAdmin || transfer.sentBy?.id === access.userId)
  );
}
