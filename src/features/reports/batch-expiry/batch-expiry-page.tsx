"use client";

import { CalendarClock, Download, Loader2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

import { StatePanel } from "@/components/master/state-panel";
import { AsyncSearchableSelect } from "@/components/shared/async-searchable-select";
import { SearchableSelect } from "@/components/shared/searchable-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatQty, historyHref } from "@/features/stock/constants";
import { searchProducts } from "@/features/stock/product-search";
import type { ProductLookupItem } from "@/features/stock/types";
import { formatCalendarDate, toDateInputValue } from "@/lib/datetime";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import { downloadCsv, field } from "../salesman-collections/csv";
import { BatchExpiryHeading } from "./heading";
import {
  DAYS_AHEAD_OPTIONS,
  toBatchExpirySearch,
  type BatchExpiryFilters,
  type BatchExpiryReport,
} from "./types";

/** Red once expired, amber under 30 days. */
function daysClass(daysLeft: number) {
  return daysLeft < 0
    ? "text-destructive font-semibold"
    : daysLeft < 30
      ? "text-primary font-semibold"
      : "";
}

const daysText = (daysLeft: number) =>
  daysLeft < 0 ? `Expired ${-daysLeft}d ago` : `${daysLeft}d`;

export function BatchExpiryView({
  filters,
  report,
  product,
}: {
  filters: BatchExpiryFilters;
  report: BatchExpiryReport;
  product: ProductLookupItem | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isNavigating, startNavigation] = useTransition();
  const showCost = report.items.some((item) => item.unitCost !== undefined);

  function navigate(next: Partial<BatchExpiryFilters>) {
    const url = `${pathname}${toBatchExpirySearch({ ...filters, ...next })}`;
    startNavigation(() => router.replace(url, { scroll: false }));
  }

  function exportCsv() {
    const headers = [
      "Code",
      "Product",
      "Remaining",
      "Expiry",
      "Days left",
      ...(showCost ? ["Unit cost"] : []),
    ];
    const rows = report.items.map((item) => [
      field(item.product.code),
      field(item.product.name),
      String(item.remaining),
      toDateInputValue(item.expiryDate),
      String(item.daysLeft),
      ...(showCost ? [field(item.unitCost ?? 0)] : []),
    ]);
    downloadCsv(
      [headers, ...rows].map((line) => line.join(",")).join("\r\n"),
      "batch-expiry.csv",
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <BatchExpiryHeading />
        <Button
          variant="outline"
          onClick={exportCsv}
          disabled={report.items.length === 0}
        >
          <Download /> Export CSV
        </Button>
      </div>

      <div className="bg-card flex flex-col gap-2 rounded-lg border p-3 sm:p-4 lg:flex-row lg:items-start">
        <div className="lg:w-72">
          <AsyncSearchableSelect
            aria-label="Product"
            value={filters.productId || null}
            valueLabel={product ? `${product.code} · ${product.name}` : null}
            onChange={(option) => navigate({ productId: option?.value ?? "" })}
            search={searchProducts}
            placeholder="All products"
            searchPlaceholder="Search name, code or barcode..."
            emptyText="No matching products"
          />
        </div>
        <div className="lg:w-60">
          <SearchableSelect
            value={filters.daysAhead || null}
            onChange={(value) => navigate({ daysAhead: value ?? "" })}
            options={DAYS_AHEAD_OPTIONS}
            placeholder="Every batch with an expiry"
            emptyText="No options"
            clearLabel="Every batch with an expiry"
          />
        </div>
        <Input
          type="date"
          aria-label="As of"
          title="Count days from this date (default today)"
          className="lg:w-44"
          value={filters.asOf}
          onChange={(event) => navigate({ asOf: event.target.value })}
        />
        {isNavigating ? (
          <Loader2
            className="text-muted-foreground size-4 shrink-0 animate-spin self-center"
            aria-label="Loading"
          />
        ) : null}
      </div>

      {report.items.length === 0 ? (
        <StatePanel icon={CalendarClock} title="No batches to show">
          No batch with stock left and an expiry date matches these filters.
        </StatePanel>
      ) : (
        <div
          aria-busy={isNavigating}
          className={cn(
            "bg-card overflow-x-auto rounded-lg border transition-opacity",
            isNavigating && "pointer-events-none opacity-60",
          )}
        >
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
                <TableHead>Expiry</TableHead>
                <TableHead className="text-right">Days left</TableHead>
                {showCost ? (
                  <TableHead className="text-right">Unit cost</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.items.map((item, index) => (
                <TableRow
                  key={`${item.product.id}-${item.expiryDate}-${index}`}
                >
                  <TableCell>
                    <Link
                      href={historyHref(item.product.id)}
                      className="font-medium hover:underline"
                    >
                      {item.product.name ?? "Unknown product"}
                    </Link>
                    <span className="text-muted-foreground block font-mono text-xs">
                      {item.product.code}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatQty(item.remaining)}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {formatCalendarDate(item.expiryDate)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-mono tabular-nums",
                      daysClass(item.daysLeft),
                    )}
                  >
                    {daysText(item.daysLeft)}
                  </TableCell>
                  {showCost ? (
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatAmount(item.unitCost ?? 0)}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
