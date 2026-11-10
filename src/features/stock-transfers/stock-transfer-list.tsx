"use client";

import {
  ArrowRightLeft,
  Ban,
  Eye,
  History,
  MessageSquare,
  MoreHorizontal,
  PackageCheck,
  Pencil,
  Plus,
  SearchX,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { ActivitySheet } from "@/components/activity/activity-sheet";
import { MasterPagination } from "@/components/master/master-pagination";
import { StatePanel } from "@/components/master/state-panel";
import { AsyncSearchableSelect } from "@/components/shared/async-searchable-select";
import { SearchableSelect } from "@/components/shared/searchable-select";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatQty } from "@/features/stock/constants";
import {
  searchProducts,
  type ProductOption,
} from "@/features/stock/product-search";
import {
  CancelVoucherDialog,
  type CancelTarget,
} from "@/features/vouchers/cancel-voucher-dialog";
import { DateRangeControl } from "@/features/vouchers/list/voucher-filter-bar";
import { formatCalendarDate } from "@/lib/datetime";
import { cn } from "@/lib/utils";

import {
  canEditTransfer,
  canReceiveTransfer,
  type StockTransferAccess,
} from "./access";
import { cancelStockTransfer } from "./actions";
import {
  STOCK_TRANSFER_CONFIG as config,
  STOCK_TRANSFER_TABS,
  STOCK_TRANSFERS_PAGE_SIZE,
  STOCK_TRANSFERS_PATH,
  stockTransferPath,
} from "./constants";
import { toStockTransferSearch } from "./filters";
import { StockTransferStatusBadge } from "./stock-transfer-status-badge";
import type {
  StockTransferFilters,
  StockTransferPage,
  TransferLocation,
} from "./types";

export function StockTransferList({
  page,
  filters,
  access,
  locations,
}: {
  page: StockTransferPage;
  filters: StockTransferFilters;
  access: StockTransferAccess;
  /** null when they couldn't be loaded: those filters are disabled. */
  locations: TransferLocation[] | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isNavigating, startNavigation] = useTransition();
  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);
  const [activity, setActivity] = useState<{
    entityId: string;
    title: string;
  } | null>(null);

  function navigate(next: Partial<StockTransferFilters>, resetPage = true) {
    const merged = { ...filters, ...(resetPage ? { page: 1 } : {}), ...next };
    startNavigation(() =>
      router.replace(`${pathname}${toStockTransferSearch(merged)}`, {
        scroll: false,
      }),
    );
  }

  // "To Receive" is the in-transit rows this user can receive (this page).
  const rows =
    filters.tab === "to-receive"
      ? page.items.filter((row) => canReceiveTransfer(access, row))
      : page.items;
  const filtered =
    filters.range !== "all" ||
    filters.fromLocationId !== "" ||
    filters.toLocationId !== "" ||
    filters.productId !== "";
  const pageCount = Math.max(
    1,
    Math.ceil(page.summary.count / STOCK_TRANSFERS_PAGE_SIZE),
  );
  const newButton = access.canCreate ? (
    <Link href={`${STOCK_TRANSFERS_PATH}/new`} className={buttonVariants()}>
      <Plus /> {config.copy.createButton}
    </Link>
  ) : null;
  const locationOptions = (locations ?? []).map((location) => ({
    value: location.id,
    label: location.name,
    description: location.path,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold">
            {config.title}
          </h1>
          <p className="text-muted-foreground text-sm">{config.description}</p>
        </div>
        {newButton}
      </div>

      <div className="bg-card space-y-3 rounded-lg border p-3 sm:p-4">
        <Tabs
          value={filters.tab}
          onValueChange={(value) =>
            navigate({ tab: value as StockTransferFilters["tab"] })
          }
        >
          <TabsList className="w-full overflow-x-auto sm:w-fit">
            {STOCK_TRANSFER_TABS.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <SearchableSelect
            value={filters.fromLocationId || null}
            onChange={(value) => navigate({ fromLocationId: value ?? "" })}
            options={locationOptions}
            placeholder={locations ? "From: any" : "Locations unavailable"}
            emptyText="No matching locations"
            clearLabel="From: any"
            disabled={locations === null}
          />
          <SearchableSelect
            value={filters.toLocationId || null}
            onChange={(value) => navigate({ toLocationId: value ?? "" })}
            options={locationOptions}
            placeholder={locations ? "To: any" : "Locations unavailable"}
            emptyText="No matching locations"
            clearLabel="To: any"
            disabled={locations === null}
          />
          <AsyncSearchableSelect<ProductOption>
            aria-label="Filter by product"
            value={filters.productId || null}
            valueLabel={filters.productName || null}
            onChange={(option) =>
              navigate({
                productId: option?.value ?? "",
                productName: option?.label ?? "",
              })
            }
            search={searchProducts}
            placeholder="Product: any"
            searchPlaceholder="Search name, code or barcode…"
            emptyText="No matching products"
          />
          <DateRangeControl
            filters={filters}
            onChange={(range) => navigate(range)}
          />
        </div>
      </div>

      {rows.length === 0 ? (
        filtered ? (
          <StatePanel
            icon={SearchX}
            title="No transfers match these filters"
            action={
              <Button
                variant="outline"
                onClick={() =>
                  navigate({
                    range: "all",
                    from: "",
                    to: "",
                    fromLocationId: "",
                    toLocationId: "",
                    productId: "",
                    productName: "",
                  })
                }
              >
                Clear filters
              </Button>
            }
          >
            Try another tab, location, product or date range.
          </StatePanel>
        ) : (
          <StatePanel
            icon={ArrowRightLeft}
            title={
              filters.tab === "to-receive"
                ? "Nothing waiting to be received"
                : "No transfers here"
            }
            action={newButton ?? undefined}
          >
            {filters.tab === "to-receive"
              ? "Transfers sent to your locations show up here until you receive them."
              : "Send stock from a warehouse, store or van to another location."}
          </StatePanel>
        )
      ) : (
        <>
          <div
            aria-busy={isNavigating}
            className={cn(
              "bg-card overflow-x-auto rounded-lg border transition-opacity",
              isNavigating && "pointer-events-none opacity-60",
            )}
          >
            <Table className="min-w-[980px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Transfer No</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead className="text-right">Products</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Sent by</TableHead>
                  <TableHead className="text-center">Comments</TableHead>
                  <TableHead className="w-10">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const viewHref = stockTransferPath(row.id);
                  const inTransit = row.status === "in_transit";
                  const canReceive = canReceiveTransfer(access, row);
                  const canEdit = canEditTransfer(access, row);
                  const openActivity = () =>
                    setActivity({
                      entityId: row.id,
                      title: `Activity · ${row.voucherNo}`,
                    });
                  return (
                    <TableRow
                      key={row.id}
                      onClick={() => router.push(viewHref)}
                      className={cn(
                        "cursor-pointer",
                        row.status === "cancelled" && "text-muted-foreground",
                        row.overdue && "bg-destructive/5",
                      )}
                    >
                      <TableCell>
                        <Link
                          href={viewHref}
                          onClick={(event) => event.stopPropagation()}
                          className="font-mono text-sm font-medium hover:underline"
                        >
                          {row.voucherNo}
                        </Link>
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatCalendarDate(row.date)}
                      </TableCell>
                      <TableCell className="text-sm">
                        {row.from.name ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {row.to.name ?? "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.lineCount}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {formatQty(row.totalQty)}
                      </TableCell>
                      <TableCell>
                        <StockTransferStatusBadge
                          status={row.status}
                          overdue={row.overdue}
                        />
                      </TableCell>
                      <TableCell className="text-sm">
                        {row.sentBy?.name ?? "—"}
                      </TableCell>
                      <TableCell className="text-center">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openActivity();
                          }}
                          aria-label={`${row.commentCount} comments — open activity`}
                          className={cn(
                            "hover:bg-muted inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-sm tabular-nums",
                            row.commentCount === 0 && "text-muted-foreground",
                          )}
                        >
                          <MessageSquare className="size-3.5" />
                          {row.commentCount}
                        </button>
                      </TableCell>
                      <TableCell
                        className="text-right"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Actions for ${row.voucherNo}`}
                              >
                                <MoreHorizontal className="size-4" />
                              </Button>
                            }
                          />
                          <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuItem
                              onClick={() => router.push(viewHref)}
                            >
                              <Eye /> View
                            </DropdownMenuItem>
                            {canReceive ? (
                              <DropdownMenuItem
                                onClick={() =>
                                  router.push(`${viewHref}/receive`)
                                }
                              >
                                <PackageCheck /> Receive
                              </DropdownMenuItem>
                            ) : null}
                            {canEdit ? (
                              <DropdownMenuItem
                                onClick={() => router.push(`${viewHref}/edit`)}
                              >
                                <Pencil /> Edit
                              </DropdownMenuItem>
                            ) : null}
                            <DropdownMenuItem onClick={openActivity}>
                              <History /> Activity &amp; Comments
                            </DropdownMenuItem>
                            {inTransit && access.canCancel ? (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  variant="destructive"
                                  onClick={() =>
                                    setCancelTarget({
                                      id: row.id,
                                      voucherNo: row.voucherNo,
                                      grandTotal: 0,
                                    })
                                  }
                                >
                                  <Ban /> Cancel transfer
                                </DropdownMenuItem>
                              </>
                            ) : null}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <MasterPagination
            page={filters.page}
            pageCount={pageCount}
            totalItems={page.summary.count}
            pageSize={STOCK_TRANSFERS_PAGE_SIZE}
            onPageChange={(next) => navigate({ page: next }, false)}
          />
        </>
      )}

      <CancelVoucherDialog
        config={config}
        cancelAction={cancelStockTransfer}
        target={cancelTarget}
        onClose={() => setCancelTarget(null)}
      />
      <ActivitySheet
        target={activity}
        onClose={() => setActivity(null)}
        entityType={config.entityType}
        subjectLabel={config.noun}
        onCommentAdded={() => startNavigation(() => router.refresh())}
      />
    </div>
  );
}
