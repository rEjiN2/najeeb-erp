"use client";

import {
  Ban,
  CircleAlert,
  CircleCheck,
  Loader2,
  PackageCheck,
  Pencil,
  Printer,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { ActivityPanel } from "@/components/activity/activity-panel";
import { RelativeTime } from "@/components/shared/relative-time";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { VoucherToolbar } from "@/components/voucher/voucher-toolbar";
import { formatQty, historyHref } from "@/features/stock/constants";
import { CancelVoucherDialog } from "@/features/vouchers/cancel-voucher-dialog";
import type { UserRef } from "@/features/vouchers/types";
import { useVoucherPdf } from "@/features/vouchers/use-voucher-pdf";
import { formatCalendarDate } from "@/lib/datetime";
import { cn } from "@/lib/utils";

import {
  canEditTransfer,
  canReceiveTransfer,
  type StockTransferAccess,
} from "./access";
import { cancelStockTransfer } from "./actions";
import {
  IN_TRANSIT_WARN_DAYS,
  STOCK_TRANSFER_CONFIG as config,
  STOCK_TRANSFERS_PATH,
  stockTransferPath,
} from "./constants";
import { StockTransferStatusBadge } from "./stock-transfer-status-badge";
import type { StockTransferDetail } from "./types";

function Stamp({
  label,
  user,
  at,
}: {
  label: string;
  user: UserRef | null;
  at: string | null;
}) {
  return (
    <span>
      {label}{" "}
      <span className="text-foreground font-medium">
        {user?.name ?? "an unknown user"}
      </span>
      {at ? (
        <>
          {" "}
          <RelativeTime value={at} />
        </>
      ) : null}
    </span>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {label}
      </dt>
      <dd className="text-sm break-words">{children}</dd>
    </div>
  );
}

export function StockTransferView({
  detail,
  access,
  justSaved,
}: {
  detail: StockTransferDetail;
  access: StockTransferAccess;
  justSaved: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [printCount, setPrintCount] = useState(0);
  const pdf = useVoucherPdf(config, {
    onPrinted: () => setPrintCount((n) => n + 1),
  });

  const { status, lines } = detail;
  const inTransit = status === "in_transit";
  const received = status === "received";
  const canReceive = canReceiveTransfer(access, detail);
  const canEdit = canEditTransfer(access, detail);
  const shortQty = received
    ? lines.reduce((sum, line) => sum + (line.qty - (line.receivedQty ?? 0)), 0)
    : 0;
  const receivedQty = lines.reduce(
    (sum, line) => sum + (line.receivedQty ?? 0),
    0,
  );

  const meta: ReactNode[] = [
    <Stamp key="s" label="Sent by" user={detail.sentBy} at={detail.sentAt} />,
  ];
  if (detail.receivedAt) {
    meta.push(
      <Stamp
        key="r"
        label="Received by"
        user={detail.receivedBy}
        at={detail.receivedAt}
      />,
    );
  }

  return (
    <div className="space-y-6">
      <VoucherToolbar
        title={`Stock Transfer ${detail.voucherNo}`}
        badge={
          <StockTransferStatusBadge status={status} overdue={detail.overdue} />
        }
        description={
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            {meta.map((part, index) => (
              <span key={index} className="contents">
                {index > 0 ? <span aria-hidden>·</span> : null}
                {part}
              </span>
            ))}
          </p>
        }
        back={{ href: STOCK_TRANSFERS_PATH, label: config.title }}
        actions={
          <>
            {status !== "cancelled" ? (
              <>
                {pdf.sizeSelect}
                <Button
                  variant="outline"
                  onClick={() => void pdf.print(detail.id, detail.voucherNo)}
                  disabled={pdf.busy !== null}
                >
                  {pdf.busy ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Printer />
                  )}
                  Print note
                </Button>
              </>
            ) : null}
            {inTransit && access.canCancel ? (
              <Button
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={() => setCancelOpen(true)}
              >
                <Ban /> Cancel transfer
              </Button>
            ) : null}
            {canEdit ? (
              <Link
                href={`${stockTransferPath(detail.id)}/edit`}
                className={buttonVariants({ variant: "outline" })}
              >
                <Pencil /> Edit
              </Link>
            ) : null}
            {canReceive ? (
              <Link
                href={`${stockTransferPath(detail.id)}/receive`}
                className={buttonVariants()}
              >
                <PackageCheck /> Receive
              </Link>
            ) : null}
          </>
        }
      />

      {justSaved ? (
        <div
          role="status"
          className="border-success/30 bg-success/5 flex items-center gap-2 rounded-lg border p-4"
        >
          <p className="text-success flex flex-1 items-center gap-2 font-medium">
            <CircleCheck className="size-5 shrink-0" />
            Transfer {detail.voucherNo} {received ? "received" : "saved"}
          </p>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Dismiss"
            onClick={() => router.replace(pathname, { scroll: false })}
          >
            <X />
          </Button>
        </div>
      ) : null}

      {detail.overdue ? (
        <div
          role="status"
          className="border-destructive/30 bg-destructive/5 text-destructive flex items-center gap-2 rounded-lg border p-4 text-sm font-medium"
        >
          <CircleAlert className="size-4 shrink-0" />
          In transit for more than {IN_TRANSIT_WARN_DAYS} days. Check with{" "}
          {detail.to.name ?? "the destination"}.
        </div>
      ) : null}

      {status === "cancelled" ? (
        <div
          role="status"
          className="border-destructive/30 bg-destructive/5 flex flex-col gap-1 rounded-lg border p-4 text-sm"
        >
          <p className="text-destructive flex items-center gap-1.5 font-medium">
            <Ban className="size-4" /> This transfer is cancelled
          </p>
          <p>
            <span className="text-muted-foreground">Reason: </span>
            {detail.cancelReason ?? "—"}
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Transfer Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Transfer No">
                  <span className="font-mono">{detail.voucherNo}</span>
                </Field>
                <Field label="Date">{formatCalendarDate(detail.date)}</Field>
                <Field label="Status">
                  <StockTransferStatusBadge status={status} />
                </Field>
                <Field label="From">
                  {detail.from.name ?? (
                    <span className="text-muted-foreground italic">
                      Unknown location
                    </span>
                  )}
                </Field>
                <Field label="To">
                  {detail.to.name ?? (
                    <span className="text-muted-foreground italic">
                      Unknown location
                    </span>
                  )}
                </Field>
                <Field label="Comments">
                  {detail.comments ? (
                    <span className="whitespace-pre-wrap">
                      {detail.comments}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </Field>
                {detail.shortfallReason ? (
                  <div className="sm:col-span-2 lg:col-span-3">
                    <Field label="Shortfall reason">
                      {detail.shortfallReason}
                    </Field>
                  </div>
                ) : null}
              </dl>
            </CardContent>
          </Card>

          <Card className="gap-4">
            <CardHeader>
              <CardTitle>Products ({lines.length})</CardTitle>
              {received && shortQty > 0 ? (
                <CardDescription>
                  {formatQty(shortQty)} came back to{" "}
                  {detail.from.name ?? "the source"}.
                </CardDescription>
              ) : null}
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Sent</TableHead>
                    {received ? (
                      <>
                        <TableHead className="text-right">Received</TableHead>
                        <TableHead className="text-right">Shortfall</TableHead>
                      </>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((line) => {
                    const short = received
                      ? line.qty - (line.receivedQty ?? 0)
                      : 0;
                    return (
                      <TableRow key={line.productId}>
                        <TableCell>
                          {line.name ? (
                            <Link
                              href={historyHref(line.productId, detail.from.id)}
                              className="hover:underline"
                            >
                              {line.name}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground italic">
                              Unknown product
                            </span>
                          )}
                          <span className="text-muted-foreground block font-mono text-xs">
                            {line.code}
                            {line.unit ? ` · ${line.unit}` : ""}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {formatQty(line.qty)}
                        </TableCell>
                        {received ? (
                          <>
                            <TableCell className="text-right font-mono tabular-nums">
                              {formatQty(line.receivedQty ?? 0)}
                            </TableCell>
                            <TableCell
                              className={cn(
                                "text-right font-mono tabular-nums",
                                short > 0
                                  ? "text-destructive"
                                  : "text-muted-foreground",
                              )}
                            >
                              {short > 0 ? formatQty(short) : "—"}
                            </TableCell>
                          </>
                        ) : null}
                      </TableRow>
                    );
                  })}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell className="font-medium">Total</TableCell>
                    <TableCell className="text-right font-mono font-semibold tabular-nums">
                      {formatQty(detail.totalQty)}
                    </TableCell>
                    {received ? (
                      <>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">
                          {formatQty(receivedQty)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">
                          {shortQty > 0 ? formatQty(shortQty) : "—"}
                        </TableCell>
                      </>
                    ) : null}
                  </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit xl:sticky xl:top-0">
          <CardHeader>
            <CardTitle>Activity</CardTitle>
            <CardDescription>
              Changes and comments, oldest first.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityPanel
              key={`${status}-${detail.updatedAt ?? ""}-${printCount}`}
              entityType={config.entityType}
              entityId={detail.id}
              subjectLabel={config.noun}
              className="max-h-[70vh]"
            />
          </CardContent>
        </Card>
      </div>

      {pdf.fallback}

      <CancelVoucherDialog
        config={config}
        cancelAction={cancelStockTransfer}
        target={
          cancelOpen
            ? { id: detail.id, voucherNo: detail.voucherNo, grandTotal: 0 }
            : null
        }
        onClose={() => setCancelOpen(false)}
      />
    </div>
  );
}
