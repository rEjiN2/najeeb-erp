"use server";

import { apiSend } from "@/lib/api";
import type { MutationResult } from "@/lib/mutation";
import { runMutation } from "@/lib/run-mutation";

import { STOCK_TRANSFERS_PATH, stockTransferPath } from "./constants";
import type { StockTransferInput } from "./types";

// Server Actions are public endpoints: the backend checks the stock-transfers
// permissions and every rule (stock available, sender, receiving location).
// Its messages are passed through for the screen to show.

interface Saved {
  id?: string;
  _id?: string;
  voucherNo: string;
}

const FORBIDDEN = "You don't have permission to do that with stock transfers.";
const idOf = (saved: Saved) => saved.id ?? saved._id ?? "";

/** Sends a new transfer (id null) or saves the one still in transit. */
export async function saveStockTransfer(
  id: string | null,
  input: StockTransferInput,
  changeNote = "",
): Promise<MutationResult> {
  const body = {
    date: input.date,
    fromLocationId: input.fromLocationId,
    toLocationId: input.toLocationId,
    comments: input.comments.trim(),
    lines: input.lines,
  };
  const note = changeNote.trim();
  return runMutation(
    id
      ? apiSend<Saved>("PATCH", `/stock-transfers/${encodeURIComponent(id)}`, {
          ...body,
          ...(note ? { changeNote: note } : {}),
        })
      : apiSend<Saved>("POST", "/stock-transfers", {
          ...body,
          comments: body.comments || undefined,
        }),
    {
      returnTo: id ? stockTransferPath(id) : `${STOCK_TRANSFERS_PATH}/new`,
      forbiddenMessage: FORBIDDEN,
      getId: idOf,
    },
  );
}

/** Every line is sent with what arrived; a reason is required when short. */
export async function receiveStockTransfer(
  id: string,
  lines: { productId: string; receivedQty: number }[],
  shortfallReason: string,
): Promise<MutationResult> {
  const reason = shortfallReason.trim();
  return runMutation(
    apiSend<Saved>(
      "POST",
      `/stock-transfers/${encodeURIComponent(id)}/receive`,
      {
        lines,
        ...(reason ? { shortfallReason: reason } : {}),
      },
    ),
    {
      returnTo: stockTransferPath(id),
      forbiddenMessage: FORBIDDEN,
      successMessage: (saved) => `Transfer ${saved.voucherNo} received`,
      getId: idOf,
    },
  );
}

export async function cancelStockTransfer(
  id: string,
  reason: string,
): Promise<MutationResult> {
  return runMutation(
    apiSend<Saved>(
      "POST",
      `/stock-transfers/${encodeURIComponent(id)}/cancel`,
      {
        reason: reason.trim(),
      },
    ),
    {
      returnTo: stockTransferPath(id),
      forbiddenMessage: FORBIDDEN,
      successMessage: (saved) => `Transfer ${saved.voucherNo} cancelled`,
    },
  );
}
