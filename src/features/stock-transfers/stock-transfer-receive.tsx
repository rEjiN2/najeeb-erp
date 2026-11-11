"use client";

import { CircleAlert, Loader2, PackageCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { FormErrorSummary } from "@/components/master/form-error-summary";
import { UnsavedChangesGuard } from "@/components/shared/unsaved-changes-guard";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { VoucherToolbar } from "@/components/voucher/voucher-toolbar";
import { formatQty } from "@/features/stock/constants";
import {
  CANCEL_REASON_MIN_LENGTH,
  REASON_MAX_LENGTH,
} from "@/features/vouchers/constants";
import { formatCalendarDate } from "@/lib/datetime";
import { cn } from "@/lib/utils";

import { receiveStockTransfer } from "./actions";
import { stockTransferPath } from "./constants";
import type { StockTransferDetail } from "./types";

const QTY = /^\d+(\.\d{1,3})?$/;
const round = (value: number) => Math.round(value * 1000) / 1000;

/** The destination confirms what arrived; the rest goes back to the source. */
export function StockTransferReceive({
  detail,
}: {
  detail: StockTransferDetail;
}) {
  const router = useRouter();
  // Defaults to the full sent quantity.
  const [received, setReceived] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      detail.lines.map((line) => [line.productId, String(line.qty)]),
    ),
  );
  const [reason, setReason] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  const rows = detail.lines.map((line) => {
    const text = (received[line.productId] ?? "").trim();
    const valid = QTY.test(text) && Number(text) <= line.qty;
    const got = valid ? Number(text) : 0;
    return {
      line,
      text,
      valid,
      got,
      shortfall: valid ? round(line.qty - got) : 0,
    };
  });
  const invalid = rows.some((row) => !row.valid);
  const short = rows.filter((row) => row.shortfall > 0);
  const shortQty = round(short.reduce((sum, row) => sum + row.shortfall, 0));
  const gotQty = round(rows.reduce((sum, row) => sum + row.got, 0));
  const reasonMissing =
    short.length > 0 && reason.trim().length < CANCEL_REASON_MIN_LENGTH;
  const fromName = detail.from.name ?? "the source";
  const toName = detail.to.name ?? "the destination";

  function review() {
    setShowErrors(true);
    setErrors([]);
    if (invalid || reasonMissing) return;
    setConfirmOpen(true);
  }

  function receive() {
    startTransition(async () => {
      try {
        const result = await receiveStockTransfer(
          detail.id,
          rows.map((row) => ({
            productId: row.line.productId,
            receivedQty: row.got,
          })),
          short.length > 0 ? reason : "",
        );
        if (!result) return; // Redirected to sign in.
        if (!result.ok) {
          setConfirmOpen(false);
          setErrors(result.messages);
          return;
        }
        if (result.message) toast.success(result.message);
        setLeaving(true);
        router.push(`${stockTransferPath(detail.id)}?saved=1`);
      } catch {
        setConfirmOpen(false);
        setErrors([
          "Couldn't reach the app. Check your connection and try again.",
        ]);
      }
    });
  }

  return (
    <div className="space-y-6">
      <VoucherToolbar
        title={`Receive Transfer ${detail.voucherNo}`}
        description={`Confirm what arrived at ${toName}.`}
        back={{ href: stockTransferPath(detail.id), label: detail.voucherNo }}
        actions={
          <>
            <Link
              href={stockTransferPath(detail.id)}
              className={buttonVariants({ variant: "outline" })}
            >
              Cancel
            </Link>
            <Button onClick={review} disabled={pending}>
              <PackageCheck /> Receive
            </Button>
          </>
        }
      />

      <FormErrorSummary messages={errors} title="Couldn't receive that" />

      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              From
            </p>
            <p className="text-sm">{fromName}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              To
            </p>
            <p className="text-sm">{toName}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Sent
            </p>
            <p className="text-sm">
              {formatCalendarDate(detail.date)}
              {detail.sentBy ? ` by ${detail.sentBy.name}` : ""}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Comments
            </p>
            <p className="text-sm">{detail.comments ?? "—"}</p>
          </div>
        </CardContent>
      </Card>

      <Card className="gap-4">
        <CardHeader>
          <CardTitle>Products ({detail.lines.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto rounded-lg border">
            <Table className="min-w-[620px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="w-32 text-right">Sent</TableHead>
                  <TableHead className="w-40 text-right">
                    Received qty
                  </TableHead>
                  <TableHead className="w-32 text-right">Shortfall</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ line, text, valid, shortfall }) => (
                  <TableRow
                    key={line.productId}
                    className={cn(
                      shortfall > 0 && "bg-primary/5",
                      showErrors && !valid && "bg-destructive/5",
                    )}
                  >
                    <TableCell className="align-top">
                      <span className="text-sm font-medium">
                        {line.name ?? "Unknown product"}
                      </span>
                      <span className="text-muted-foreground block font-mono text-xs">
                        {line.code}
                        {line.unit ? ` · ${line.unit}` : ""}
                      </span>
                      {!valid ? (
                        <p className="text-destructive mt-1 flex items-start gap-1 text-xs">
                          <CircleAlert className="mt-0.5 size-3 shrink-0" />
                          Enter 0 to {formatQty(line.qty)}, up to 3 decimals.
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-right align-top font-mono tabular-nums">
                      {formatQty(line.qty)}
                    </TableCell>
                    <TableCell className="align-top">
                      <Input
                        aria-label={`Received quantity for ${line.name ?? "product"}`}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={line.qty}
                        step="0.001"
                        value={text}
                        onChange={(event) => {
                          setReceived((prev) => ({
                            ...prev,
                            [line.productId]: event.target.value,
                          }));
                          setDirty(true);
                        }}
                        className="text-right font-mono"
                        aria-invalid={!valid ? true : undefined}
                      />
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right align-top font-mono tabular-nums",
                        shortfall > 0
                          ? "text-destructive"
                          : "text-muted-foreground",
                      )}
                    >
                      {shortfall > 0 ? formatQty(shortfall) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell className="font-medium">Total</TableCell>
                  <TableCell className="text-right font-mono font-semibold tabular-nums">
                    {formatQty(detail.totalQty)}
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold tabular-nums">
                    {formatQty(gotQty)}
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold tabular-nums">
                    {shortQty > 0 ? formatQty(shortQty) : "—"}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>

          {short.length > 0 ? (
            <div className="border-primary/40 bg-primary/5 space-y-2 rounded-lg border p-3">
              <p className="text-sm font-medium">
                {formatQty(shortQty)} will go back to {fromName}.
              </p>
              <Label htmlFor="tr-shortfall">
                Reason for the shortfall{" "}
                <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="tr-shortfall"
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setDirty(true);
                }}
                maxLength={REASON_MAX_LENGTH}
                placeholder="e.g. 2 boxes damaged in transit"
                aria-invalid={showErrors && reasonMissing ? true : undefined}
              />
              {showErrors && reasonMissing ? (
                <p className="text-destructive text-sm">
                  A reason is required when less than the sent quantity is
                  received.
                </p>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Receive {detail.voucherNo}?</DialogTitle>
            <DialogDescription>
              {formatQty(gotQty)} of {formatQty(detail.totalQty)} will be added
              to {toName}.{" "}
              {shortQty > 0
                ? `${formatQty(shortQty)} on ${short.length} line${short.length === 1 ? "" : "s"} will return to ${fromName}.`
                : "Nothing goes back to the source."}
            </DialogDescription>
          </DialogHeader>
          {short.length > 0 ? (
            <ul className="divide-y text-sm">
              {short.map((row) => (
                <li
                  key={row.line.productId}
                  className="flex justify-between gap-4 py-1.5"
                >
                  <span>{row.line.name ?? "Unknown product"}</span>
                  <span className="font-mono tabular-nums">
                    {formatQty(row.shortfall)} back
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Back
            </Button>
            <Button onClick={receive} disabled={pending}>
              {pending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <PackageCheck />
              )}
              Receive
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UnsavedChangesGuard when={dirty && !leaving} />
    </div>
  );
}
