"use client";

import { Loader2, PackageCheck, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { FormErrorSummary } from "@/components/master/form-error-summary";
import { AsyncSearchableSelect } from "@/components/shared/async-searchable-select";
import { SearchableSelect } from "@/components/shared/searchable-select";
import { UnsavedChangesGuard } from "@/components/shared/unsaved-changes-guard";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { VoucherToolbar } from "@/components/voucher/voucher-toolbar";
import {
  LOCATION_TYPE_LABELS,
  type StockLocation,
} from "@/features/locations/types";
import type { ProductGroup } from "@/features/product-groups/types";
import { PRODUCTS_PATH } from "@/features/products/constants";
import { formatQty } from "@/features/stock/constants";
import {
  toProductOption,
  type ProductOption,
} from "@/features/stock/product-search";
import type { ProductLookupItem } from "@/features/stock/types";
import type { Unit } from "@/features/units/types";
import { browserApi } from "@/lib/browser-api";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  composeBundling,
  getPartInfo,
  loadRecipe,
  previewParts,
} from "./actions";
import {
  BundleProductDrawer,
  type CreatedBundle,
} from "./bundle-product-drawer";
import { BUNDLING_PATH, bundlingPath } from "./constants";
import type { ComposeSaved, WorkspacePreview } from "./types";

interface Row {
  key: string;
  productId: string;
  code: string | null;
  name: string | null;
  unit: string | null;
  qty: string;
}

interface Output {
  id: string;
  code: string;
  name: string;
  unit: string | null;
  salePrice?: number;
}

const WHOLE = /^[1-9]\d*$/;
const QTY = /^\d+(\.\d{1,3})?$/;
const MONEY = /^\d+(\.\d{1,2})?$/;

let seq = 0;
const newKey = () => `part-${++seq}`;

const lookup = (type: string, query: string, signal: AbortSignal) => {
  const params = new URLSearchParams({ limit: "30", type });
  if (query) params.set("q", query.slice(0, 100));
  return browserApi<ProductLookupItem[]>(`/products/lookup?${params}`, {
    signal,
  });
};

/** Active products by type from GET /products; unlike the lookup it says
 * which have a recipe (isBundle). */
const listProducts = (type: string, query: string, signal: AbortSignal) => {
  const params = new URLSearchParams({ limit: "100", type, status: "active" });
  if (query) params.set("q", query.slice(0, 100));
  return browserApi<{ items: (ProductLookupItem & { isBundle: boolean })[] }>(
    `/products?${params}`,
    { signal },
  );
};

/** Stock products only: a bundle can't hold bundles or services. */
async function searchStockProducts(query: string, signal: AbortSignal) {
  const result = await lookup("stock", query, signal);
  if (!result.ok) return result;
  return { ok: true as const, data: result.data.map(toProductOption) };
}

/** Every active stock product; those with a recipe are tagged and first. */
async function searchOutputs(query: string, signal: AbortSignal) {
  const [stock, legacy] = await Promise.all([
    listProducts("stock", query, signal),
    listProducts("bundle", query, signal), // old rows typed "bundle"
  ]);
  if (!stock.ok) return stock;
  const items = [
    ...stock.data.items,
    ...(legacy.ok
      ? legacy.data.items.map((item) => ({ ...item, isBundle: true }))
      : []),
  ];
  const option = (item: (typeof items)[number]) => ({
    ...toProductOption(item),
    ...(item.isBundle ? { badge: "Bundle" } : {}),
  });
  return {
    ok: true as const,
    data: [
      ...items.filter((item) => item.isBundle).map(option),
      ...items.filter((item) => !item.isBundle).map(option),
    ],
  };
}

/**
 * Bundle mode of the Bundling screen: pick or create the output product,
 * set its parts, watch availability and cost, then Pack (POST
 * /bundlings/compose). Unbundle stays in BundlingForm.
 */
export function BundleWorkspace({
  today,
  locations,
  lockLocation,
  groups,
  units,
  canCreateProduct,
  canManageRecipe,
  initialProductId,
  modeSwitch,
}: {
  today: string;
  locations: StockLocation[];
  lockLocation: boolean;
  groups: ProductGroup[];
  units: Unit[];
  /** products:manage */
  canCreateProduct: boolean;
  /** bundles:manage */
  canManageRecipe: boolean;
  initialProductId?: string;
  modeSwitch: ReactNode;
}) {
  const [locationId, setLocationId] = useState<string | null>(
    locations.length === 1 ? locations[0]!.id : null,
  );
  const [output, setOutput] = useState<Output | null>(null);
  const [loadingRecipe, setLoadingRecipe] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [extra, setExtra] = useState("");
  const [qtyText, setQtyText] = useState("1");
  const [date, setDate] = useState(today);
  const [remarks, setRemarks] = useState("");
  const [saveRecipe, setSaveRecipe] = useState(false);
  const [updatePrice, setUpdatePrice] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [done, setDone] = useState<ComposeSaved | null>(null);
  const [tick, setTick] = useState(0);
  const [pending, startTransition] = useTransition();
  const latest = useRef<string | null>(null);

  const qty = WHOLE.test(qtyText.trim()) ? Number(qtyText) : null;
  const extraCost =
    extra.trim() === "" ? 0 : MONEY.test(extra.trim()) ? Number(extra) : null;
  const partQty = (row: Row) =>
    QTY.test(row.qty.trim()) ? Number(row.qty) : 0;
  const rowsValid = rows.length > 0 && rows.every((row) => partQty(row) > 0);
  const futureDate = date > today;
  const touch = () => setDirty(true);

  // Loads the product's saved recipe (prefill) and sale price.
  async function pick(next: Output, isNew = false) {
    latest.current = next.id;
    setOutput(next);
    setDone(null);
    setErrors([]);
    setRows([]);
    setExtra("");
    setLoadingRecipe(true);
    touch();
    const [recipe, info] = await Promise.all([
      loadRecipe(next.id),
      next.salePrice === undefined ? getPartInfo(next.id) : null,
    ]);
    if (latest.current !== next.id) return;
    if (info) setOutput({ ...next, salePrice: info.salePrice });
    if (!recipe.ok) {
      setErrors(recipe.messages);
    } else if (recipe.recipe) {
      setRows(
        recipe.recipe.components.map((part) => ({
          key: newKey(),
          productId: part.productId,
          code: part.code,
          name: part.name,
          unit: part.unit,
          qty: String(part.qty),
        })),
      );
      setExtra(String(recipe.recipe.extraCostPerUnit));
    }
    setSaveRecipe(canManageRecipe && (isNew || !recipe.ok || !recipe.recipe));
    setLoadingRecipe(false);
  }

  // "Edit in Bundling" from the product form lands here with ?product=.
  useEffect(() => {
    if (!initialProductId) return;
    void getPartInfo(initialProductId).then((info) => {
      if (!info.name) return;
      void pick({
        id: initialProductId,
        code: info.code ?? "",
        name: info.name,
        unit: info.unit,
        salePrice: info.salePrice,
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialProductId]);

  function onCreated(product: CreatedBundle) {
    void pick(product, true);
  }

  function addPart(option: ProductOption | null) {
    if (!option) return;
    if (option.value === output?.id) {
      toast.info("A bundle can't contain itself");
      return;
    }
    if (rows.some((row) => row.productId === option.value)) {
      toast.info(`${option.code} ${option.label} is already a part`);
      return;
    }
    setRows((prev) => [
      ...prev,
      {
        key: newKey(),
        productId: option.value,
        code: option.code,
        name: option.label,
        unit: option.unit,
        qty: "",
      },
    ]);
    touch();
  }

  const update = (key: string, patch: Partial<Row>) => {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
    touch();
  };

  // Live panel: follows location, quantity, parts and extra cost.
  const [result, setResult] = useState<{
    key: string;
    data: WorkspacePreview | null;
    errors: string[];
  } | null>(null);
  const active = Boolean(
    locationId && qty !== null && rowsValid && extraCost !== null,
  );
  const key = `${tick}|${locationId}|${qty}|${extraCost}|${rows
    .map((row) => `${row.productId}:${row.qty}`)
    .join(",")}`;
  const loaded = result?.key === key;
  const checking = active && !loaded;
  const preview = active && loaded ? result.data : null;
  const previewError = active && loaded ? result.errors : [];

  useEffect(() => {
    if (!locationId || qty === null || !rowsValid || extraCost === null) return;
    let cancelled = false;
    const parts = rows.map((row) => ({
      productId: row.productId,
      qtyPerBundle: partQty(row),
    }));
    const timer = setTimeout(() => {
      previewParts(locationId, qty, parts, extraCost)
        .then((next) => {
          if (cancelled) return;
          setResult(
            next.ok
              ? { key, data: next.data, errors: [] }
              : { key, data: null, errors: next.messages },
          );
        })
        .catch(() => {
          if (cancelled) return;
          setResult({
            key,
            data: null,
            errors: [
              "Couldn't reach the app. Check your connection and try again.",
            ],
          });
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const shortParts = preview?.parts.filter((part) => part.short > 0) ?? [];
  const blocked = shortParts.length > 0;
  const cost = preview?.costPerUnit;
  const sale = output?.salePrice;
  const unitOf = (productId: string) =>
    rows.find((row) => row.productId === productId)?.unit ?? "";

  function submit(packQty: number) {
    setShowErrors(true);
    setErrors([]);
    const problems: string[] = [];
    if (!output) problems.push("Pick the product you are making.");
    if (!locationId) problems.push("Pick a location.");
    if (!rowsValid) {
      problems.push("Add the parts, each with a quantity above 0.");
    }
    if (extraCost === null) problems.push("Extra cost must be 0 or more.");
    if (futureDate) problems.push("The date can't be in the future.");
    if (packQty > 0 && qty === null)
      problems.push("Enter a whole number of bundles.");
    if (problems.length > 0) {
      setErrors(problems);
      return;
    }
    if (!output || !locationId || extraCost === null) return;
    startTransition(async () => {
      try {
        const saved = await composeBundling({
          locationId,
          date,
          qty: packQty,
          productId: output.id,
          parts: rows.map((row) => ({
            productId: row.productId,
            qtyPerBundle: partQty(row),
          })),
          extraCostPerUnit: extraCost,
          saveRecipe: packQty === 0 ? true : saveRecipe,
          updatePrice,
          remarks,
        });
        if (!saved) return; // Redirected to sign in.
        if (!saved.ok) {
          setErrors(saved.messages);
          return;
        }
        if (saved.data) setDone(saved.data);
        setDirty(false);
        setShowErrors(false);
        setTick((n) => n + 1);
      } catch {
        setErrors([
          "Couldn't reach the app. Check your connection and try again.",
        ]);
      }
    });
  }

  const busy = pending || loadingRecipe;

  return (
    <div className="space-y-6">
      <VoucherToolbar
        title="New Bundling"
        description="Pack parts into bundles, or break bundles back into parts."
        back={{ href: BUNDLING_PATH, label: "Bundling" }}
        actions={
          <>
            <Link
              href={BUNDLING_PATH}
              className={buttonVariants({ variant: "outline" })}
            >
              Cancel
            </Link>
            {canManageRecipe ? (
              <Button
                variant="outline"
                onClick={() => submit(0)}
                disabled={busy || !output}
              >
                <Save />
                Save recipe only
              </Button>
            ) : null}
            <Button
              onClick={() => submit(qty ?? 1)}
              disabled={busy || !output || blocked || checking}
            >
              {pending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <PackageCheck />
              )}
              {pending ? "Packing…" : "Pack"}
            </Button>
          </>
        }
      />

      <FormErrorSummary messages={errors} />

      {done ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-600/30 bg-emerald-600/5 p-3 text-sm"
        >
          {done.bundling ? (
            <>
              Packed. Product{" "}
              <Link
                href={`${PRODUCTS_PATH}?q=${encodeURIComponent(done.product.code)}`}
                className="font-medium underline"
              >
                {done.product.code} {done.product.name}
              </Link>
              , bundling{" "}
              <Link
                href={bundlingPath(done.bundling.id)}
                className="font-mono font-medium underline"
              >
                {done.bundling.voucherNo}
              </Link>
              .
            </>
          ) : (
            <>
              Recipe saved for{" "}
              <Link
                href={`${PRODUCTS_PATH}?q=${encodeURIComponent(done.product.code)}`}
                className="font-medium underline"
              >
                {done.product.code} {done.product.name}
              </Link>
              .
            </>
          )}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card className="gap-4">
            <CardHeader>
              <CardTitle>What are you making?</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">{modeSwitch}</div>
              <div className="space-y-2 sm:col-span-2">
                <Label>
                  Output product <span className="text-destructive">*</span>
                </Label>
                <AsyncSearchableSelect<ProductOption>
                  aria-label="Output product"
                  value={output?.id ?? null}
                  valueLabel={output ? `${output.code} ${output.name}` : null}
                  onChange={(option) =>
                    option &&
                    void pick({
                      id: option.value,
                      code: option.code,
                      name: option.label,
                      unit: option.unit,
                    })
                  }
                  search={searchOutputs}
                  placeholder="Pick or create the bundle"
                  searchPlaceholder="Search name, code or barcode…"
                  emptyText="No matching products"
                  allowClear={false}
                  footer={
                    canCreateProduct && units.length > 0
                      ? (close) => (
                          <Button
                            type="button"
                            variant="ghost"
                            className="w-full justify-start"
                            onClick={() => {
                              close();
                              setDrawer(true);
                            }}
                          >
                            <Plus /> Create new product
                          </Button>
                        )
                      : undefined
                  }
                />
                {showErrors && !output ? (
                  <p className="text-destructive text-sm">Pick a product.</p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label>
                  Location <span className="text-destructive">*</span>
                </Label>
                <SearchableSelect
                  value={locationId}
                  onChange={(value) => {
                    setLocationId(value);
                    touch();
                  }}
                  options={locations.map((location) => ({
                    value: location.id,
                    label: location.name,
                    description: location.code,
                    badge: LOCATION_TYPE_LABELS[location.type],
                  }))}
                  placeholder="Pick a warehouse, store or van"
                  emptyText="No matching locations"
                  allowClear={false}
                  disabled={lockLocation}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bw-qty">
                  Bundles to make <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="bw-qty"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={qtyText}
                  onChange={(event) => {
                    setQtyText(event.target.value);
                    touch();
                  }}
                  aria-invalid={showErrors && qty === null ? true : undefined}
                  className="text-right font-mono"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bw-date">
                  Date <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="bw-date"
                  type="date"
                  value={date}
                  max={today}
                  onChange={(event) => {
                    setDate(event.target.value);
                    touch();
                  }}
                  aria-invalid={showErrors && futureDate ? true : undefined}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bw-remarks">Remarks</Label>
                <Textarea
                  id="bw-remarks"
                  value={remarks}
                  onChange={(event) => {
                    setRemarks(event.target.value);
                    touch();
                  }}
                  placeholder="Optional"
                  className="min-h-9"
                />
              </div>
            </CardContent>
          </Card>

          <Card className="gap-4">
            <CardHeader>
              <CardTitle>
                Parts{output ? ` of ${output.name}` : ""}
                {loadingRecipe ? (
                  <Loader2 className="text-muted-foreground ml-2 inline size-4 animate-spin" />
                ) : null}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {output && rows.length > 0 && !loadingRecipe ? (
                <p className="text-muted-foreground text-xs">
                  Changes here apply to this packing
                  {canManageRecipe
                    ? "; tick Save these parts to keep them"
                    : ""}
                  .
                </p>
              ) : null}
              <div className="overflow-x-auto rounded-lg border">
                <Table className="min-w-[420px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Part</TableHead>
                      <TableHead className="w-40 text-right">
                        Qty per bundle
                      </TableHead>
                      <TableHead className="w-10">
                        <span className="sr-only">Remove</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.key}>
                        <TableCell className="align-top">
                          <span className="text-sm font-medium">
                            {row.name ?? "Unknown product"}
                          </span>
                          <span className="text-muted-foreground block font-mono text-xs">
                            {row.code}
                          </span>
                        </TableCell>
                        <TableCell className="align-top">
                          <div className="flex items-center gap-2">
                            <Input
                              aria-label={`Quantity of ${row.name ?? "part"} per bundle`}
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="0.001"
                              value={row.qty}
                              onChange={(event) =>
                                update(row.key, { qty: event.target.value })
                              }
                              placeholder="0"
                              className="text-right font-mono"
                            />
                            <span className="text-muted-foreground w-8 text-xs">
                              {row.unit}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="align-top">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Remove ${row.name ?? "part"}`}
                            onClick={() => {
                              setRows((prev) =>
                                prev.filter((p) => p.key !== row.key),
                              );
                              touch();
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {rows.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="text-muted-foreground py-6 text-center text-sm"
                        >
                          {output
                            ? "No parts yet. Add them below."
                            : "Pick or create the product first."}
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </div>
              <div className="max-w-sm">
                <AsyncSearchableSelect<ProductOption>
                  aria-label="Add a part"
                  value={null}
                  onChange={addPart}
                  search={searchStockProducts}
                  placeholder="+ Add a part"
                  searchPlaceholder="Search name, code or barcode…"
                  emptyText="No matching stock products"
                  allowClear={false}
                  disabled={!output || busy}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bw-extra">
                  Extra cost per bundle (AED){" "}
                  <span className="text-muted-foreground font-normal">
                    labour, packaging
                  </span>
                </Label>
                <Input
                  id="bw-extra"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={extra}
                  onChange={(event) => {
                    setExtra(event.target.value);
                    touch();
                  }}
                  aria-invalid={extraCost === null ? true : undefined}
                  placeholder="0.00"
                  className="max-w-40 text-right font-mono"
                />
              </div>
              {canManageRecipe ? (
                <Label className="flex items-center gap-2 font-normal">
                  <Checkbox
                    checked={saveRecipe}
                    onCheckedChange={(checked) => {
                      setSaveRecipe(checked === true);
                      touch();
                    }}
                  />
                  Save these parts as the recipe
                </Label>
              ) : null}
              <Label className="flex items-center gap-2 font-normal">
                <Checkbox
                  checked={updatePrice}
                  onCheckedChange={(checked) => {
                    setUpdatePrice(checked === true);
                    touch();
                  }}
                />
                Update the bundle&apos;s purchase price
              </Label>
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit gap-4 lg:sticky lg:top-4">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle>
              Availability
              {checking ? (
                <Loader2 className="text-muted-foreground ml-2 inline size-4 animate-spin" />
              ) : null}
            </CardTitle>
            {preview ? (
              <p className="text-sm">
                Up to{" "}
                <span className="font-mono font-semibold tabular-nums">
                  {formatQty(preview.maxBundles)}
                </span>
              </p>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-3">
            <FormErrorSummary messages={previewError} title="Couldn't check" />
            {blocked ? (
              <p
                role="alert"
                className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border p-3 text-sm"
              >
                You can make up to {formatQty(preview?.maxBundles)}.{" "}
                {shortParts.map((part) => part.productName).join(", ")} short.
              </p>
            ) : null}
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Part</TableHead>
                    <TableHead className="text-right">Needs</TableHead>
                    <TableHead className="text-right">Have</TableHead>
                    <TableHead className="text-right">Short</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview?.parts.map((part) => (
                    <TableRow
                      key={part.productId}
                      className={cn(part.short > 0 && "bg-destructive/5")}
                    >
                      <TableCell className="text-sm">
                        {part.productName ?? "Unknown product"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm tabular-nums">
                        {formatQty(part.required)}{" "}
                        <span className="text-muted-foreground">
                          {unitOf(part.productId)}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm tabular-nums">
                        {formatQty(part.available)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-mono text-sm tabular-nums",
                          part.short > 0 && "text-destructive font-semibold",
                        )}
                      >
                        {part.short > 0 ? formatQty(part.short) : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                  {!preview ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-muted-foreground py-6 text-center text-sm"
                      >
                        Pick a location and add parts with quantities.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
            {cost !== undefined ? (
              <div className="space-y-1 text-sm">
                <p>
                  Est. cost per bundle{" "}
                  <span className="font-mono font-semibold tabular-nums">
                    AED {formatAmount(cost)}
                  </span>
                </p>
                {sale !== undefined ? (
                  <p>
                    Sale price{" "}
                    <span className="font-mono tabular-nums">
                      AED {formatAmount(sale)}
                    </span>
                    {sale > 0 ? (
                      <>
                        {" · "}margin{" "}
                        <span
                          className={cn(
                            "font-mono font-semibold tabular-nums",
                            sale - cost < 0 && "text-destructive",
                          )}
                        >
                          AED {formatAmount(sale - cost)} (
                          {(((sale - cost) / sale) * 100).toFixed(1)}%)
                        </span>
                      </>
                    ) : null}
                  </p>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <BundleProductDrawer
        open={drawer}
        onOpenChange={setDrawer}
        groups={groups}
        units={units}
        onCreated={onCreated}
      />
      <UnsavedChangesGuard when={dirty} />
    </div>
  );
}
