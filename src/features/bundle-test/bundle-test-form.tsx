"use client";

import { Loader2, PackageCheck, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { FormErrorSummary } from "@/components/master/form-error-summary";
import { AsyncSearchableSelect } from "@/components/shared/async-searchable-select";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/shared/searchable-select";
import { UnsavedChangesGuard } from "@/components/shared/unsaved-changes-guard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { BUNDLE_MASTERS_PATH } from "@/features/bundle-masters/constants";
import { searchPartProducts } from "@/features/bundle-masters/part-search";
import type {
  BundleMaster,
  BundleMasterPage,
} from "@/features/bundle-masters/types";
import { getPartInfo } from "@/features/bundling/actions";
import {
  BUNDLING_PATH,
  bundlingPath,
  type BundlingMode,
} from "@/features/bundling/constants";
import type { ComposeSaved } from "@/features/bundling/types";
import {
  LOCATION_TYPE_LABELS,
  type StockLocation,
} from "@/features/locations/types";
import { formatQty } from "@/features/stock/constants";
import type { ProductOption } from "@/features/stock/product-search";
import { browserApi } from "@/lib/browser-api";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  editBundleTest,
  getStockAt,
  packBundleTest,
  previewBundleTest,
} from "./actions";
import {
  EXTRA_COST_TYPES,
  type BundleTestPreview,
  type EditingBundling,
  type ExtraCostType,
} from "./types";

interface Row {
  key: string;
  productId: string;
  code: string | null;
  name: string | null;
  unit: string | null;
  qty: string;
  /** Part of the bundle master (can change qty, not be removed). */
  fromMaster: boolean;
}

interface ExtraRow {
  key: string;
  type: ExtraCostType;
  note: string;
  amount: string;
}

interface MasterOption extends SearchableSelectOption {
  master: BundleMaster;
}

const WHOLE = /^[1-9]\d*$/;
const QTY = /^\d+(\.\d{1,3})?$/;
const MONEY = /^\d+(\.\d{1,2})?$/;
const MODE_LABELS: Record<BundlingMode, string> = {
  bundle: "Bundle",
  unbundle: "Unbundle",
};

let seq = 0;
const newKey = () => `row-${++seq}`;

// The backend keeps one text label per extra cost: "Labour" or "Labour: note".
const toLabel = (row: ExtraRow) =>
  row.note.trim() ? `${row.type}: ${row.note.trim()}` : row.type;

function fromLabel(label: string, amount: number): ExtraRow {
  const type = EXTRA_COST_TYPES.find(
    (candidate) => label === candidate || label.startsWith(`${candidate}: `),
  );
  return {
    key: newKey(),
    type: type ?? "Other",
    note: type ? label.slice(type.length + 2) : label,
    amount: String(amount),
  };
}

/** Active bundle masters only (GET /bundle-masters), never normal products. */
async function searchBundles(query: string, signal: AbortSignal) {
  const params = new URLSearchParams({ status: "active", pageSize: "100" });
  if (query) params.set("q", query.slice(0, 100));
  const result = await browserApi<BundleMasterPage>(
    `/bundle-masters?${params}`,
    { signal },
  );
  if (!result.ok) return result;
  return {
    ok: true as const,
    data: result.data.items.map((master): MasterOption => ({
      value: master.id,
      label: master.name,
      description: master.code,
      master,
    })),
  };
}

const sum = (rows: { amount: number }[]) =>
  Math.round(rows.reduce((total, row) => total + row.amount, 0) * 100) / 100;

/**
 * Bundle Test: pack or unbundle a bundle master at a location, adjusting the
 * parts for this packing. With `editing` it edits a saved bundling instead
 * (PUT /bundlings/:id): mode and product are fixed, the number is kept.
 */
export function BundleTestForm({
  today,
  locations,
  lockLocation,
  canManageBundles,
  canViewCost,
  editing,
}: {
  today: string;
  locations: StockLocation[];
  lockLocation: boolean;
  /** bundles:manage */
  canManageBundles: boolean;
  /** products:view-cost */
  canViewCost: boolean;
  editing?: EditingBundling;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<BundlingMode>(editing?.mode ?? "bundle");
  const [locationId, setLocationId] = useState<string | null>(
    editing?.locationId ?? (locations.length === 1 ? locations[0]!.id : null),
  );
  const [master, setMaster] = useState<BundleMaster | null>(null);
  const product = editing
    ? {
        id: editing.product.id,
        code: editing.product.code ?? "",
        name: editing.product.name ?? "",
      }
    : master
      ? { id: master.id, code: master.code, name: master.name }
      : null;
  const [rows, setRows] = useState<Row[]>(
    () =>
      editing?.parts.map((part) => ({
        key: newKey(),
        productId: part.productId,
        code: part.code,
        name: part.name,
        unit: null,
        qty: String(part.qty),
        fromMaster: false,
      })) ?? [],
  );
  // Bundle default extra cost per bundle: carried as is, shown in the totals.
  const [baseExtra, setBaseExtra] = useState<number | undefined>(
    editing?.extraCostPerUnit,
  );
  const [extras, setExtras] = useState<ExtraRow[]>(
    () => editing?.extraCosts.map((e) => fromLabel(e.label, e.amount)) ?? [],
  );
  const [margin, setMargin] = useState("20");
  // Each mode has its own date and quantity.
  const initialDate = editing?.date.slice(0, 10) ?? today;
  const [dates, setDates] = useState<Record<BundlingMode, string>>({
    bundle: initialDate,
    unbundle: initialDate,
  });
  const [qtys, setQtys] = useState<Record<BundlingMode, string>>({
    bundle: String(editing?.qty ?? 1),
    unbundle: String(editing?.qty ?? 1),
  });
  const [remarks, setRemarks] = useState(editing?.remarks ?? "");
  const [saveMaster, setSaveMaster] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [done, setDone] = useState<ComposeSaved | null>(null);
  const [tick, setTick] = useState(0);
  const [pending, startTransition] = useTransition();

  const bundleMode = mode === "bundle";
  const date = dates[mode];
  const qtyText = qtys[mode];
  const qty = WHOLE.test(qtyText.trim()) ? Number(qtyText) : null;
  const partQty = (row: Row) =>
    QTY.test(row.qty.trim()) ? Number(row.qty) : 0;
  const rowsValid = rows.length > 0 && rows.every((row) => partQty(row) > 0);
  const showExtras = bundleMode && (!editing || canViewCost);
  const extrasValid = extras.every((row) => MONEY.test(row.amount.trim()));
  const extraCosts = extras.map((row) => ({
    label: toLabel(row),
    amount: Number(row.amount) || 0,
  }));
  const marginValid = MONEY.test(margin.trim());
  const touch = () => setDirty(true);

  // Units of the parts (the master only lists code and name).
  const missingUnits = rows.map((row) => row.productId).join(",");
  useEffect(() => {
    const todo = rows.filter((row) => row.unit === null);
    if (todo.length === 0) return;
    let cancelled = false;
    void Promise.all(todo.map((row) => getPartInfo(row.productId))).then(
      (infos) => {
        if (cancelled) return;
        setRows((prev) =>
          prev.map((row) => {
            const index = todo.findIndex((t) => t.productId === row.productId);
            return index >= 0 && row.unit === null
              ? { ...row, unit: infos[index]!.unit ?? "" }
              : row;
          }),
        );
      },
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingUnits]);

  function pick(next: BundleMaster) {
    setMaster(next);
    setDone(null);
    setErrors([]);
    setSaveMaster(false);
    setBaseExtra(next.defaultExtraCostPerUnit);
    setRows(
      next.parts.map((part) => ({
        key: newKey(),
        productId: part.productId,
        code: part.productCode,
        name: part.productName,
        unit: null,
        qty: String(part.qtyPerBundle),
        fromMaster: true,
      })),
    );
    touch();
  }

  function addPart(option: ProductOption | null) {
    if (!option) return;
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
        unit: option.unit ?? "",
        qty: "",
        fromMaster: false,
      },
    ]);
    touch();
  }

  const setRowQty = (key: string, value: string) => {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, qty: value } : row)),
    );
    touch();
  };
  const updateExtra = (key: string, patch: Partial<ExtraRow>) => {
    setExtras((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
    touch();
  };

  // What this saved bundling already holds, so the stock shown is "before it".
  const sameLocation = editing && locationId === editing.locationId;
  const ownPart = (productId: string) =>
    sameLocation && editing.mode === "bundle"
      ? (editing.parts.find((p) => p.productId === productId)?.qty ?? 0) *
        editing.qty
      : 0;

  // Stock of the output bundle at the location.
  const [bundleStock, setBundleStock] = useState<number | null>(null);
  useEffect(() => {
    if (!product || !locationId) return;
    let cancelled = false;
    void getStockAt(product.code, product.id, locationId).then((value) => {
      if (!cancelled) setBundleStock(value);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id, locationId, tick]);
  const bundleBefore =
    bundleStock === null
      ? null
      : bundleStock +
        (sameLocation
          ? editing.mode === "bundle"
            ? -editing.qty
            : editing.qty
          : 0);

  // Live panel (bundle mode): follows location, quantity, parts and costs.
  const [result, setResult] = useState<{
    key: string;
    data: BundleTestPreview | null;
    errors: string[];
  } | null>(null);
  const active = Boolean(
    bundleMode &&
    product &&
    locationId &&
    qty !== null &&
    rowsValid &&
    extrasValid,
  );
  const key = `${tick}|${product?.id}|${locationId}|${qty}|${margin}|${baseExtra}|${extraCosts
    .map((e) => `${e.label}=${e.amount}`)
    .join(",")}|${rows.map((row) => `${row.productId}:${row.qty}`).join(",")}`;
  const loaded = result?.key === key;
  const checking = active && !loaded;
  const preview = active && loaded ? result.data : null;
  const previewError = active && loaded ? result.errors : [];

  useEffect(() => {
    if (!active || !product || !locationId || qty === null) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      previewBundleTest({
        ...(editing ? {} : { productId: product.id }),
        locationId,
        qty,
        parts: rows.map((row) => ({
          productId: row.productId,
          qtyPerBundle: partQty(row),
        })),
        ...(baseExtra !== undefined ? { extraCostPerUnit: baseExtra } : {}),
        extraCosts,
        ...(marginValid ? { marginPercent: Number(margin) } : {}),
      })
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

  // Stock per part: before / needed / after (this bundling's own parts added back).
  const stockRows = bundleMode
    ? (preview?.parts.map((part) => {
        const before = part.onHandBefore + ownPart(part.productId);
        const after = Math.round((before - part.required) * 1000) / 1000;
        return {
          productId: part.productId,
          name: part.productName,
          before,
          needed: part.required,
          after,
          short: Math.max(
            0,
            Math.round((part.required - before) * 1000) / 1000,
          ),
        };
      }) ?? [])
    : (qty === null ? [] : rows).map((row) => ({
        productId: row.productId,
        name: row.name,
        before: null,
        needed: Math.round(partQty(row) * (qty ?? 0) * 1000) / 1000,
        after: null,
        short: 0,
      }));
  const shortages = bundleMode
    ? stockRows
        .filter((row) => row.short > 0)
        .map((row) => ({
          name: row.name,
          needed: row.needed,
          has: row.before ?? 0,
          short: row.short,
        }))
    : bundleBefore !== null && qty !== null && bundleBefore < qty
      ? [
          {
            name: product?.name ?? null,
            needed: qty,
            has: bundleBefore,
            short: qty - bundleBefore,
          },
        ]
      : [];
  const blocked = shortages.length > 0;
  const unitOf = (productId: string) =>
    rows.find((row) => row.productId === productId)?.unit ?? "";

  const extraTotal =
    Math.round(((baseExtra ?? 0) * (qty ?? 0) + sum(extraCosts)) * 100) / 100;
  const cost = canViewCost ? preview?.costPerBundle : undefined;

  function submit() {
    const problems: string[] = [];
    if (!product) problems.push("Pick the output bundle.");
    if (!locationId) problems.push("Pick a location.");
    if (qty === null) problems.push("Enter a whole number of bundles.");
    if (bundleMode && !rowsValid) {
      problems.push("Each part needs a quantity above 0.");
    }
    if (showExtras && !extrasValid) {
      problems.push("Each extra cost needs an amount of 0 or more.");
    }
    if (date > today) problems.push("The date can't be in the future.");
    setErrors(problems);
    if (problems.length > 0 || !product || !locationId || qty === null) return;
    const parts = rows.map((row) => ({
      productId: row.productId,
      qtyPerBundle: partQty(row),
    }));
    startTransition(async () => {
      try {
        if (editing) {
          const saved = await editBundleTest(editing.id, {
            date,
            locationId,
            qty,
            remarks,
            ...(bundleMode ? { parts } : {}),
            ...(showExtras ? { extraCosts } : {}),
          });
          if (!saved) return; // Redirected to sign in.
          if (!saved.ok) {
            setErrors(saved.messages);
            return;
          }
          if (saved.message) toast.success(saved.message);
          setDirty(false);
          router.push(`${bundlingPath(editing.id)}?saved=1`);
          return;
        }
        const saved = await packBundleTest({
          mode,
          productId: product.id,
          locationId,
          date,
          qty,
          parts,
          extraCostPerUnit: baseExtra ?? 0,
          extraCosts,
          saveRecipe: bundleMode && canManageBundles && saveMaster,
          remarks,
        });
        if (!saved) return;
        if (!saved.ok) {
          setErrors(saved.messages);
          return;
        }
        if (saved.data) setDone(saved.data);
        setDirty(false);
        setTick((n) => n + 1);
      } catch {
        setErrors([
          "Couldn't reach the app. Check your connection and try again.",
        ]);
      }
    });
  }

  const title = editing ? `Edit ${editing.voucherNo}` : "Bundle Test";
  const verb = bundleMode ? "Pack" : "Unbundle";

  return (
    <div className="space-y-6">
      <VoucherToolbar
        title={title}
        back={
          editing
            ? { href: bundlingPath(editing.id), label: editing.voucherNo }
            : { href: BUNDLING_PATH, label: "Bundling" }
        }
        description={
          editing
            ? `${MODE_LABELS[mode]} · the number stays the same.`
            : "Pack or unbundle a bundle master, adjusting its parts for this packing."
        }
        actions={
          <Button
            onClick={submit}
            disabled={
              pending || !product || blocked || (bundleMode && checking)
            }
          >
            {pending ? (
              <Loader2 className="animate-spin" />
            ) : editing ? (
              <Save />
            ) : (
              <PackageCheck />
            )}
            {pending ? "Saving…" : editing ? "Save changes" : verb}
          </Button>
        }
      />

      <FormErrorSummary messages={errors} />

      {done?.bundling ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-600/30 bg-emerald-600/5 p-3 text-sm"
        >
          {bundleMode ? "Packed" : "Unbundled"} {done.product.code}{" "}
          {done.product.name}. Bundling{" "}
          <Link
            href={bundlingPath(done.bundling.id)}
            className="font-mono font-medium underline"
          >
            {done.bundling.voucherNo}
          </Link>
          .
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-6">
          <Card className="gap-4">
            <CardHeader>
              <CardTitle>
                {bundleMode
                  ? "What are you making?"
                  : "What are you breaking up?"}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {editing ? null : (
                <div className="flex gap-2 sm:col-span-2">
                  {(["bundle", "unbundle"] as const).map((value) => (
                    <Button
                      key={value}
                      type="button"
                      variant={mode === value ? "default" : "outline"}
                      onClick={() => {
                        setMode(value);
                        setErrors([]);
                      }}
                    >
                      {MODE_LABELS[value]}
                    </Button>
                  ))}
                </div>
              )}
              <div className="space-y-2 sm:col-span-2">
                <Label>
                  Output bundle <span className="text-destructive">*</span>
                </Label>
                {editing ? (
                  <p className="text-sm font-medium">
                    {editing.product.code} {editing.product.name}
                  </p>
                ) : (
                  <AsyncSearchableSelect<MasterOption>
                    aria-label="Output bundle"
                    value={master?.id ?? null}
                    valueLabel={master ? `${master.code} ${master.name}` : null}
                    onChange={(option) => option && pick(option.master)}
                    search={searchBundles}
                    placeholder="Pick a bundle"
                    searchPlaceholder="Search name, code or barcode…"
                    emptyText="No active bundles yet."
                    allowClear={false}
                    footer={() => (
                      <Link
                        href={BUNDLE_MASTERS_PATH}
                        className="text-muted-foreground block px-2 py-1.5 text-sm underline"
                      >
                        Add or manage bundles in Masters &gt; Bundles
                      </Link>
                    )}
                  />
                )}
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
                <Label htmlFor="bt-qty">
                  {bundleMode ? "Bundles to make" : "Bundles to unbundle"}{" "}
                  <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="bt-qty"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={qtyText}
                  onChange={(event) => {
                    setQtys((prev) => ({
                      ...prev,
                      [mode]: event.target.value,
                    }));
                    touch();
                  }}
                  aria-invalid={qty === null ? true : undefined}
                  className="text-right font-mono"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bt-date">
                  {MODE_LABELS[mode]} date{" "}
                  <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="bt-date"
                  type="date"
                  value={date}
                  max={today}
                  onChange={(event) => {
                    setDates((prev) => ({
                      ...prev,
                      [mode]: event.target.value,
                    }));
                    touch();
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label>{MODE_LABELS[mode]} number</Label>
                <p className="font-mono text-sm">
                  {editing ? editing.voucherNo : "Assigned when you save"}
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="bt-remarks">Remarks</Label>
                <Textarea
                  id="bt-remarks"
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
              <CardTitle>Parts{product ? ` of ${product.name}` : ""}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {bundleMode && product ? (
                <p className="text-muted-foreground text-xs">
                  Changes here apply to this {editing ? "bundling" : "packing"}{" "}
                  only
                  {!editing && canManageBundles
                    ? "; tick Save changes to the bundle master to keep them"
                    : ""}
                  .
                </p>
              ) : null}
              <div className="overflow-x-auto rounded-lg border">
                <Table className="min-w-[420px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Part</TableHead>
                      <TableHead className="w-44 text-right">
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
                            {row.fromMaster ? (
                              <Badge
                                variant="outline"
                                className="ml-2 font-normal"
                              >
                                From bundle
                              </Badge>
                            ) : null}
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
                              disabled={!bundleMode}
                              onChange={(event) =>
                                setRowQty(row.key, event.target.value)
                              }
                              placeholder="0"
                              className="text-right font-mono"
                            />
                            <span className="text-muted-foreground w-10 text-xs">
                              {row.unit}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="align-top">
                          {row.fromMaster || !bundleMode ? null : (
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
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                    {rows.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="text-muted-foreground py-6 text-center text-sm"
                        >
                          Pick the output bundle to load its parts.
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </div>
              {bundleMode ? (
                <div className="max-w-sm">
                  <AsyncSearchableSelect<ProductOption>
                    aria-label="Add a part"
                    value={null}
                    onChange={addPart}
                    search={searchPartProducts}
                    placeholder="+ Add a part"
                    searchPlaceholder="Search name, code or barcode…"
                    emptyText="No matching stock products"
                    allowClear={false}
                    disabled={!product || pending}
                  />
                </div>
              ) : null}
              {!bundleMode ? (
                <p className="text-muted-foreground text-xs">
                  Unbundling returns the saved parts of the bundle.
                </p>
              ) : null}
              {!editing && bundleMode && canManageBundles ? (
                <Label className="flex items-center gap-2 font-normal">
                  <Checkbox
                    checked={saveMaster}
                    onCheckedChange={(checked) => {
                      setSaveMaster(checked === true);
                      touch();
                    }}
                  />
                  Save changes to the bundle master
                </Label>
              ) : null}
            </CardContent>
          </Card>

          {showExtras ? (
            <Card className="gap-4">
              <CardHeader>
                <CardTitle>Extra costs</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-muted-foreground text-xs">
                  Batch totals (not per bundle), on top of the parts.
                </p>
                {extras.map((row) => (
                  <div
                    key={row.key}
                    className="grid grid-cols-[8rem_minmax(0,1fr)_7rem_auto] items-center gap-2"
                  >
                    <Select
                      value={row.type}
                      onValueChange={(value) =>
                        value &&
                        updateExtra(row.key, { type: value as ExtraCostType })
                      }
                      items={Object.fromEntries(
                        EXTRA_COST_TYPES.map((type) => [type, type]),
                      )}
                    >
                      <SelectTrigger aria-label="Cost type" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EXTRA_COST_TYPES.map((type) => (
                          <SelectItem key={type} value={type}>
                            {type}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      aria-label="Note"
                      value={row.note}
                      maxLength={80}
                      placeholder="Note"
                      onChange={(event) =>
                        updateExtra(row.key, { note: event.target.value })
                      }
                    />
                    <Input
                      aria-label="Amount (AED)"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      value={row.amount}
                      placeholder="0.00"
                      aria-invalid={
                        MONEY.test(row.amount.trim()) ? undefined : true
                      }
                      onChange={(event) =>
                        updateExtra(row.key, { amount: event.target.value })
                      }
                      className="text-right font-mono"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Remove cost"
                      onClick={() => {
                        setExtras((prev) =>
                          prev.filter((e) => e.key !== row.key),
                        );
                        touch();
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setExtras((prev) => [
                      ...prev,
                      { key: newKey(), type: "Labour", note: "", amount: "" },
                    ]);
                    touch();
                  }}
                >
                  <Plus /> Add cost
                </Button>
                <div className="space-y-1 text-sm">
                  {baseExtra ? (
                    <p className="text-muted-foreground">
                      Bundle default: AED {formatAmount(baseExtra)} per bundle
                    </p>
                  ) : null}
                  <p>
                    Batch total{" "}
                    <span className="font-mono font-semibold tabular-nums">
                      AED {formatAmount(extraTotal)}
                    </span>
                  </p>
                </div>
                {canViewCost ? (
                  <div className="space-y-2">
                    <Label htmlFor="bt-margin">Planned margin %</Label>
                    <Input
                      id="bt-margin"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      value={margin}
                      onChange={(event) => setMargin(event.target.value)}
                      aria-invalid={marginValid ? undefined : true}
                      className="max-w-32 text-right font-mono"
                    />
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <Card className="h-fit gap-4 lg:sticky lg:top-4">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle>
              Stock
              {checking ? (
                <Loader2 className="text-muted-foreground ml-2 inline size-4 animate-spin" />
              ) : null}
            </CardTitle>
            {bundleMode && preview ? (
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
              <div
                role="alert"
                className="border-destructive/30 bg-destructive/5 text-destructive space-y-1 rounded-lg border p-3 text-sm"
              >
                {shortages.map((row, index) => (
                  <p key={`${row.name}-${index}`}>
                    {row.name ?? "Product"} is short by{" "}
                    <span className="font-mono font-semibold">
                      {formatQty(row.short)}
                    </span>{" "}
                    (needs {formatQty(row.needed)}, has {formatQty(row.has)}).
                  </p>
                ))}
              </div>
            ) : null}
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead className="text-right">Before</TableHead>
                    <TableHead className="text-right">
                      {bundleMode ? "Needed" : "Returned"}
                    </TableHead>
                    <TableHead className="text-right">After</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stockRows.map((row) => (
                    <TableRow
                      key={row.productId}
                      className={cn(row.short > 0 && "bg-destructive/5")}
                    >
                      <TableCell className="text-sm">
                        {row.name ?? "Unknown product"}
                        <span className="text-muted-foreground ml-1 text-xs">
                          {unitOf(row.productId)}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm tabular-nums">
                        {row.before === null ? "—" : formatQty(row.before)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm tabular-nums">
                        {formatQty(row.needed)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-mono text-sm tabular-nums",
                          row.short > 0 && "text-destructive font-semibold",
                        )}
                      >
                        {row.after === null ? "—" : formatQty(row.after)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {product && qty !== null ? (
                    <TableRow className="bg-muted/40 font-medium">
                      <TableCell className="text-sm">
                        {product.name} (bundle)
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm tabular-nums">
                        {bundleBefore === null ? "—" : formatQty(bundleBefore)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm tabular-nums">
                        {bundleMode ? "+" : "−"}
                        {formatQty(qty)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm tabular-nums">
                        {bundleBefore === null
                          ? "—"
                          : formatQty(
                              bundleMode
                                ? bundleBefore + qty
                                : bundleBefore - qty,
                            )}
                      </TableCell>
                    </TableRow>
                  ) : null}
                  {stockRows.length === 0 && !product ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-muted-foreground py-6 text-center text-sm"
                      >
                        Pick a bundle and a location.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
            {bundleMode && cost !== undefined && preview ? (
              <div className="space-y-1 text-sm">
                <p>
                  Parts cost{" "}
                  <span className="font-mono tabular-nums">
                    AED {formatAmount(preview.partsCost ?? 0)}
                  </span>
                  {" + extra "}
                  <span className="font-mono tabular-nums">
                    AED {formatAmount(preview.extraCostTotal ?? 0)}
                  </span>
                </p>
                <p>
                  Cost per bundle{" "}
                  <span className="font-mono font-semibold tabular-nums">
                    AED {formatAmount(cost)}
                  </span>
                  {" · batch "}
                  <span className="font-mono tabular-nums">
                    AED {formatAmount(preview.totalCost ?? 0)}
                  </span>
                </p>
                {preview.suggestedPrice !== undefined ? (
                  <>
                    <p>
                      Selling price{" "}
                      <span className="font-mono font-semibold tabular-nums">
                        AED {formatAmount(preview.suggestedPrice)}
                      </span>{" "}
                      <span className="text-muted-foreground">
                        at {margin}% margin
                      </span>
                    </p>
                    <p>
                      Expected profit{" "}
                      <span className="font-mono font-semibold tabular-nums">
                        AED {formatAmount(preview.expectedProfitPerBundle ?? 0)}
                      </span>{" "}
                      per bundle ·{" "}
                      <span className="font-mono font-semibold tabular-nums">
                        AED {formatAmount(preview.expectedProfitTotal ?? 0)}
                      </span>{" "}
                      for all
                    </p>
                  </>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <UnsavedChangesGuard when={dirty} />
    </div>
  );
}
