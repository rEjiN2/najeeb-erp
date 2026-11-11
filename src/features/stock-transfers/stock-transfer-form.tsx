"use client";

import { CircleAlert, Loader2, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { FormErrorSummary } from "@/components/master/form-error-summary";
import { AsyncSearchableSelect } from "@/components/shared/async-searchable-select";
import { SearchableSelect } from "@/components/shared/searchable-select";
import { UnsavedChangesGuard } from "@/components/shared/unsaved-changes-guard";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { rowErrorsOf } from "@/features/opening-stock/opening-stock-form";
import { formatQty } from "@/features/stock/constants";
import {
  searchProducts,
  type ProductOption,
} from "@/features/stock/product-search";
import type { StockSummaryPage } from "@/features/stock/types";
import { browserApi } from "@/lib/browser-api";
import { cn } from "@/lib/utils";

import { saveStockTransfer } from "./actions";
import { STOCK_TRANSFERS_PATH, stockTransferPath } from "./constants";
import type { StockTransferLine, TransferLocation } from "./types";

interface DraftLine {
  key: string;
  productId: string;
  code: string | null;
  name: string | null;
  unit: string | null;
  qty: string;
}

const QTY = /^\d+(\.\d{1,3})?$/;

let seq = 0;
const newKey = () => `line-${++seq}`;

const lineOf = (
  product: Pick<DraftLine, "productId" | "code" | "name" | "unit">,
  qty = "",
): DraftLine => ({ key: newKey(), ...product, qty });

/** What the source holds of one product (GET /stock/summary); null when the
 * user can't see stock or it couldn't be loaded. */
async function fetchAvailable(
  locationId: string,
  line: DraftLine,
  signal: AbortSignal,
): Promise<number | null> {
  const params = new URLSearchParams({ locationId, pageSize: "20" });
  if (line.code) params.set("q", line.code);
  const result = await browserApi<StockSummaryPage>(
    `/stock/summary?${params}`,
    { signal },
  );
  if (!result.ok) return null;
  const row = result.data.items.find(
    (item) => item.productId === line.productId,
  );
  return (
    row?.byLocation.find((place) => place.locationId === locationId)?.qty ?? 0
  );
}

interface StockTransferFormProps {
  today: string;
  /** What the user may send from (their own, when scoped). */
  fromLocations: TransferLocation[];
  toLocations: TransferLocation[];
  /** Present when editing a transfer that is still in transit. */
  existing?: {
    id: string;
    voucherNo: string;
    date: string;
    fromLocationId: string;
    toLocationId: string;
    comments: string;
    lines: StockTransferLine[];
  };
}

export function StockTransferForm({
  today,
  fromLocations,
  toLocations,
  existing,
}: StockTransferFormProps) {
  const router = useRouter();
  const [date, setDate] = useState(
    existing ? existing.date.slice(0, 10) : today,
  );
  const [fromId, setFromId] = useState<string | null>(
    existing?.fromLocationId ??
      (fromLocations.length === 1 ? fromLocations[0]!.id : null),
  );
  const [toId, setToId] = useState<string | null>(
    existing?.toLocationId ?? null,
  );
  const [comments, setComments] = useState(existing?.comments ?? "");
  const [lines, setLines] = useState<DraftLine[]>(() =>
    (existing?.lines ?? []).map((line) =>
      lineOf(
        {
          productId: line.productId,
          code: line.code,
          name: line.name,
          unit: line.unit,
        },
        String(line.qty),
      ),
    ),
  );
  const [changeNote, setChangeNote] = useState("");
  const [dirty, setDirty] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  // Stock at the source by `${locationId}:${productId}`; null = unknown.
  const [available, setAvailable] = useState<Record<string, number | null>>({});

  const touch = () => setDirty(true);
  const change = (next: DraftLine[]) => {
    setLines(next);
    touch();
  };
  const update = (key: string, patch: Partial<DraftLine>) =>
    change(
      lines.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );

  const stockKey = (productId: string) => `${fromId}:${productId}`;
  const missing = fromId
    ? lines.filter((line) => !(stockKey(line.productId) in available))
    : [];
  const missingKey = missing.map((line) => line.productId).join(",");

  // Loads the source's stock for lines not yet known (source or lines changed).
  useEffect(() => {
    if (!fromId || missing.length === 0) return;
    const controller = new AbortController();
    void Promise.all(
      missing.map(async (line) => ({
        key: `${fromId}:${line.productId}`,
        qty: await fetchAvailable(fromId, line, controller.signal).catch(
          () => null,
        ),
      })),
    ).then((rows) => {
      if (controller.signal.aborted) return;
      setAvailable((prev) => ({
        ...prev,
        ...Object.fromEntries(rows.map((row) => [row.key, row.qty])),
      }));
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromId, missingKey]);

  const qtyOf = (line: DraftLine) =>
    QTY.test(line.qty.trim()) ? Number(line.qty) : 0;
  const totalQty = lines.reduce((sum, line) => sum + qtyOf(line), 0);
  const holds = (line: DraftLine) => available[stockKey(line.productId)];
  const overCount = lines.filter((line) => {
    const have = holds(line);
    return typeof have === "number" && qtyOf(line) > have;
  }).length;

  const { byRow, general } = rowErrorsOf(serverErrors);
  const localError = (line: DraftLine) =>
    !QTY.test(line.qty.trim()) || !(Number(line.qty) > 0)
      ? "Enter a quantity greater than 0, up to 3 decimals."
      : null;
  const hasLocalErrors = lines.some((line) => localError(line) !== null);
  const futureDate = date > today;
  const sameLocation = fromId !== null && fromId === toId;

  function addProduct(option: ProductOption | null) {
    if (!option) return;
    if (lines.some((line) => line.productId === option.value)) {
      toast.info(`${option.code} ${option.label} is already on a line`);
      return;
    }
    change([
      ...lines,
      lineOf({
        productId: option.value,
        code: option.code,
        name: option.label,
        unit: option.unit,
      }),
    ]);
  }

  function save() {
    setShowErrors(true);
    setServerErrors([]);
    if (
      !fromId ||
      !toId ||
      sameLocation ||
      lines.length === 0 ||
      hasLocalErrors ||
      !date ||
      futureDate
    ) {
      return;
    }
    const input = {
      date,
      fromLocationId: fromId,
      toLocationId: toId,
      comments,
      lines: lines.map((line) => ({
        productId: line.productId,
        qty: qtyOf(line),
      })),
    };
    startTransition(async () => {
      try {
        const result = await saveStockTransfer(
          existing?.id ?? null,
          input,
          changeNote,
        );
        if (!result) return; // Redirected to sign in.
        if (!result.ok) {
          setServerErrors(result.messages);
          return;
        }
        setLeaving(true);
        const id = result.id ?? existing?.id;
        router.push(
          id ? `${stockTransferPath(id)}?saved=1` : STOCK_TRANSFERS_PATH,
        );
      } catch {
        setServerErrors([
          "Couldn't reach the app. Check your connection and try again.",
        ]);
      }
    });
  }

  const backHref = existing
    ? stockTransferPath(existing.id)
    : STOCK_TRANSFERS_PATH;
  const options = (list: TransferLocation[]) =>
    list.map((location) => ({
      value: location.id,
      label: location.name,
      description: location.path,
    }));

  return (
    <div className="space-y-6">
      <VoucherToolbar
        title={
          existing
            ? `Edit Transfer ${existing.voucherNo}`
            : "New Stock Transfer"
        }
        description="Stock leaves the source when you save and stays in transit until the destination receives it."
        back={
          existing
            ? { href: backHref, label: existing.voucherNo }
            : { href: STOCK_TRANSFERS_PATH, label: "Stock Transfers" }
        }
        actions={
          <>
            <Link
              href={backHref}
              className={buttonVariants({ variant: "outline" })}
            >
              Cancel
            </Link>
            <Button onClick={save} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Save />}
              {pending ? "Saving…" : existing ? "Save changes" : "Send"}
            </Button>
          </>
        }
      />

      <FormErrorSummary messages={general} />
      {showErrors && lines.length === 0 ? (
        <FormErrorSummary messages={["Add at least one product."]} />
      ) : null}

      <Card className="gap-4">
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <Label>
              From <span className="text-destructive">*</span>
            </Label>
            <SearchableSelect
              value={fromId}
              onChange={(value) => {
                setFromId(value);
                touch();
              }}
              options={options(fromLocations)}
              placeholder="Pick the source"
              emptyText="No matching locations"
              allowClear={false}
            />
            {showErrors && !fromId ? (
              <p className="text-destructive text-sm">Pick the source.</p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label>
              To <span className="text-destructive">*</span>
            </Label>
            <SearchableSelect
              value={toId}
              onChange={(value) => {
                setToId(value);
                touch();
              }}
              options={options(toLocations)}
              placeholder="Pick the destination"
              emptyText="No matching locations"
              allowClear={false}
            />
            {showErrors && !toId ? (
              <p className="text-destructive text-sm">Pick the destination.</p>
            ) : sameLocation ? (
              <p className="text-destructive text-sm">
                From and to must be different.
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="tr-date">
              Date <span className="text-destructive">*</span>
            </Label>
            <Input
              id="tr-date"
              type="date"
              value={date}
              max={today}
              onChange={(event) => {
                setDate(event.target.value);
                touch();
              }}
              aria-invalid={showErrors && futureDate ? true : undefined}
            />
            {showErrors && futureDate ? (
              <p className="text-destructive text-sm">
                The date can&apos;t be in the future.
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="tr-comments">Comments</Label>
            <Textarea
              id="tr-comments"
              value={comments}
              onChange={(event) => {
                setComments(event.target.value);
                touch();
              }}
              placeholder="e.g. Morning van load"
              className="min-h-9"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="gap-4">
        <CardHeader>
          <CardTitle>Products ({lines.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="overflow-x-auto rounded-lg border">
            <Table className="min-w-[640px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead className="w-36 text-right">
                    Available at source
                  </TableHead>
                  <TableHead className="w-40 text-right">Qty</TableHead>
                  <TableHead className="w-10">
                    <span className="sr-only">Remove</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((line, index) => {
                  const have = fromId ? holds(line) : undefined;
                  const over = typeof have === "number" && qtyOf(line) > have;
                  const rowErrors = [
                    ...(showErrors && localError(line)
                      ? [localError(line)!]
                      : []),
                    ...(byRow.get(index + 1) ?? []),
                  ];
                  return (
                    <TableRow
                      key={line.key}
                      className={cn(rowErrors.length > 0 && "bg-destructive/5")}
                    >
                      <TableCell className="text-muted-foreground align-top text-sm tabular-nums">
                        {index + 1}
                      </TableCell>
                      <TableCell className="align-top">
                        <span className="text-sm font-medium">
                          {line.name ?? "Unknown product"}
                        </span>
                        <span className="text-muted-foreground block font-mono text-xs">
                          {line.code}
                          {line.unit ? ` · ${line.unit}` : ""}
                        </span>
                        {rowErrors.map((message) => (
                          <p
                            key={message}
                            className="text-destructive mt-1 flex items-start gap-1 text-xs"
                          >
                            <CircleAlert className="mt-0.5 size-3 shrink-0" />
                            {message}
                          </p>
                        ))}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right align-top font-mono text-sm tabular-nums",
                          over ? "text-destructive" : "text-muted-foreground",
                        )}
                      >
                        {!fromId ? (
                          "—"
                        ) : have === undefined ? (
                          <Loader2 className="ml-auto size-3.5 animate-spin" />
                        ) : have === null ? (
                          "—"
                        ) : (
                          formatQty(have)
                        )}
                        {over ? (
                          <span className="block font-sans text-xs">
                            More than available
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="align-top">
                        <Input
                          aria-label={`Quantity for ${line.name ?? "product"}`}
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="0.001"
                          value={line.qty}
                          onChange={(event) =>
                            update(line.key, { qty: event.target.value })
                          }
                          placeholder="0"
                          className="text-right font-mono"
                          aria-invalid={rowErrors.length > 0 ? true : undefined}
                        />
                      </TableCell>
                      <TableCell className="align-top">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove ${line.name ?? "line"}`}
                          onClick={() =>
                            change(lines.filter((l) => l.key !== line.key))
                          }
                        >
                          <Trash2 />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {lines.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="text-muted-foreground py-8 text-center text-sm"
                    >
                      No products yet. Add one below.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell />
                  <TableCell className="font-medium">
                    Total ({lines.length} product{lines.length === 1 ? "" : "s"}
                    )
                  </TableCell>
                  <TableCell />
                  <TableCell className="text-right font-mono font-semibold tabular-nums">
                    {formatQty(totalQty)}
                  </TableCell>
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="w-full max-w-sm">
              <AsyncSearchableSelect<ProductOption>
                aria-label="Add a product"
                value={null}
                onChange={addProduct}
                search={searchProducts}
                placeholder="+ Add a product"
                searchPlaceholder="Search name, code or barcode…"
                emptyText="No matching products"
                allowClear={false}
              />
            </div>
            {overCount > 0 ? (
              <p className="text-destructive text-sm">
                {overCount} line{overCount === 1 ? "" : "s"} more than the
                source holds. Saving is refused unless the company allows
                negative stock.
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {existing ? (
        <div className="bg-card space-y-2 rounded-lg border p-4">
          <Label htmlFor="tr-change-note">
            Reason for change{" "}
            <span className="text-muted-foreground font-normal">
              (optional)
            </span>
          </Label>
          <Input
            id="tr-change-note"
            value={changeNote}
            onChange={(event) => {
              setChangeNote(event.target.value);
              touch();
            }}
            maxLength={500}
          />
        </div>
      ) : null}

      <UnsavedChangesGuard when={dirty && !leaving} />
    </div>
  );
}
