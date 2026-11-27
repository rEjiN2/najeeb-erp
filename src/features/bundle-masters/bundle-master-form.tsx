"use client";

import { Trash2 } from "lucide-react";
import { useMemo, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import {
  FieldError,
  FormErrorSummary,
} from "@/components/master/form-error-summary";
import { GeneratedCode } from "@/components/master/generated-code";
import { MasterFormFooter } from "@/components/master/master-form-footer";
import { AsyncSearchableSelect } from "@/components/shared/async-searchable-select";
import { SearchableSelect } from "@/components/shared/searchable-select";
import { Button } from "@/components/ui/button";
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
import { groupPathOptions } from "@/features/product-groups/group-options";
import type { ProductGroup } from "@/features/product-groups/types";
import { DEFAULT_VAT_RATE } from "@/features/products/constants";
import {
  PRODUCT_STATUSES,
  PRODUCT_STATUS_LABELS,
  type ProductStatus,
} from "@/features/products/types";
import type { ProductOption } from "@/features/stock/product-search";
import type { Unit } from "@/features/units/types";
import { groupErrors, type MutationResult } from "@/lib/mutation";

import { DEFAULT_BUNDLE_GROUP_NAME } from "./constants";
import { searchPartProducts } from "./part-search";
import type { BundleMaster, BundleMasterInput } from "./types";

type Field =
  | "name"
  | "productGroupId"
  | "unitId"
  | "salePrice"
  | "vatRate"
  | "barcode"
  | "defaultExtraCostPerUnit";

// Backend messages → field. class-validator text starts with the property;
// the service's own read 'Barcode X is already used', 'named "X" already exists'.
const FIELD_MATCHERS: ReadonlyArray<readonly [Field, RegExp]> = [
  ["barcode", /^barcode\b|\bbarcode\b/i],
  ["name", /^name\b|named ".*" already exists/i],
  ["defaultExtraCostPerUnit", /^defaultExtraCostPerUnit\b/i],
  ["productGroupId", /^productGroupId\b|product group/i],
  ["unitId", /^unitId\b|\bunit\b/i],
  ["salePrice", /^salePrice\b/i],
  ["vatRate", /^vatRate\b/i],
];

const MONEY = /^\d+(\.\d{1,2})?$/;
const QTY = /^\d+(\.\d{1,3})?$/;

interface Row {
  productId: string;
  code: string | null;
  name: string | null;
  unit: string | null;
  qty: string;
}

export function BundleMasterForm({
  initialValue,
  groups,
  units,
  onSubmit,
}: {
  initialValue: BundleMaster | null;
  groups: ProductGroup[];
  units: Unit[];
  onSubmit: (values: BundleMasterInput) => Promise<MutationResult>;
}) {
  const isEdit = initialValue !== null;
  const [name, setName] = useState(initialValue?.name ?? "");
  const [groupId, setGroupId] = useState<string | null>(
    () =>
      initialValue?.productGroupId ??
      groups.find(
        (group) =>
          group.name.trim().toLowerCase() ===
          DEFAULT_BUNDLE_GROUP_NAME.toLowerCase(),
      )?.id ??
      null,
  );
  const [unitId, setUnitId] = useState<string | null>(
    initialValue?.unitId ?? null,
  );
  const [salePrice, setSalePrice] = useState(
    initialValue ? String(initialValue.salePrice) : "",
  );
  const [vatRate, setVatRate] = useState(
    String(initialValue?.vatRate ?? DEFAULT_VAT_RATE),
  );
  const [barcode, setBarcode] = useState(initialValue?.barcode ?? "");
  const [status, setStatus] = useState<ProductStatus>(
    initialValue?.status ?? "active",
  );
  const [extra, setExtra] = useState(
    initialValue ? String(initialValue.defaultExtraCostPerUnit) : "",
  );
  const [rows, setRows] = useState<Row[]>(
    () =>
      initialValue?.parts.map((part) => ({
        productId: part.productId,
        code: part.productCode,
        name: part.productName,
        unit: null,
        qty: String(part.qtyPerBundle),
      })) ?? [],
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const { fields, general } = groupErrors<Field>(errors, FIELD_MATCHERS);

  const groupOptions = useMemo(() => groupPathOptions(groups), [groups]);
  const allowedUnitIds = groups.find((g) => g.id === groupId)?.allowedUnitIds;
  const unitOptions = units
    .filter((u) => !allowedUnitIds?.length || allowedUnitIds.includes(u.id))
    .map((u) => ({ value: u.id, label: u.symbol, description: u.name }));

  function pickGroup(id: string | null) {
    setGroupId(id);
    const group = groups.find((candidate) => candidate.id === id);
    if (!group) return;
    if (group.defaultUnitId) setUnitId(group.defaultUnitId);
    else if (
      group.allowedUnitIds.length > 0 &&
      unitId &&
      !group.allowedUnitIds.includes(unitId)
    ) {
      setUnitId(null);
    }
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
        productId: option.value,
        code: option.code,
        name: option.label,
        unit: option.unit,
        qty: "",
      },
    ]);
  }

  const setQty = (productId: string, qty: string) =>
    setRows((prev) =>
      prev.map((row) => (row.productId === productId ? { ...row, qty } : row)),
    );

  function validate(): string[] {
    const problems: string[] = [];
    if (!name.trim()) problems.push("name should not be empty");
    if (!groupId) problems.push("productGroupId: pick the product group");
    if (!unitId) problems.push("unitId: pick the unit");
    if (salePrice.trim() && !MONEY.test(salePrice.trim())) {
      problems.push("salePrice must be 0 or more, with up to 2 decimals");
    }
    if (vatRate.trim() && !MONEY.test(vatRate.trim())) {
      problems.push("vatRate must be 0 or more, with up to 2 decimals");
    } else if (Number(vatRate) > 100) {
      problems.push("vatRate must not be greater than 100");
    }
    if (extra.trim() && !MONEY.test(extra.trim())) {
      problems.push(
        "defaultExtraCostPerUnit must be 0 or more, with up to 2 decimals",
      );
    }
    if (rows.length === 0) problems.push("Add at least one part.");
    else if (
      rows.some((row) => !QTY.test(row.qty.trim()) || Number(row.qty) <= 0)
    ) {
      problems.push("Each part needs a quantity above 0 (up to 3 decimals).");
    }
    return problems;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const problems = validate();
    if (problems.length > 0) {
      setErrors(problems);
      return;
    }
    const input: BundleMasterInput = {
      name,
      productGroupId: groupId!,
      unitId: unitId!,
      salePrice: salePrice.trim() ? Number(salePrice) : 0,
      vatRate: vatRate.trim() ? Number(vatRate) : 0,
      barcode,
      status,
      defaultExtraCostPerUnit: extra.trim() ? Number(extra) : 0,
      parts: rows.map((row) => ({
        productId: row.productId,
        qtyPerBundle: Number(row.qty),
      })),
    };
    startTransition(async () => {
      const result = await onSubmit(input);
      setErrors(result.ok ? [] : result.messages);
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-1 flex-col overflow-hidden"
    >
      <div className="min-w-0 flex-1 space-y-4 overflow-y-auto p-4">
        <FormErrorSummary messages={general} />

        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <section className="space-y-3 rounded-lg border p-4">
            <h3 className="text-sm font-medium">Basic</h3>
            <GeneratedCode code={initialValue?.code ?? null} />
            <div className="space-y-2">
              <Label htmlFor="bundle-name">
                Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bundle-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={200}
                aria-invalid={Boolean(fields.name)}
                autoFocus={!isEdit}
              />
              <FieldError id="bundle-name-error" message={fields.name} />
            </div>
            <div className="space-y-2">
              <Label>
                Group <span className="text-destructive">*</span>
              </Label>
              <SearchableSelect
                value={groupId}
                onChange={pickGroup}
                options={groupOptions}
                placeholder="Select group"
                emptyText="No matching groups. Add one under Product Groups."
                allowClear={false}
                disabled={pending}
              />
              <FieldError
                id="bundle-group-error"
                message={fields.productGroupId}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>
                  Unit <span className="text-destructive">*</span>
                </Label>
                <SearchableSelect
                  value={unitId}
                  onChange={setUnitId}
                  options={unitOptions}
                  placeholder="Select unit"
                  emptyText="No matching units. Add one under Units."
                  allowClear={false}
                  disabled={pending}
                />
                <FieldError id="bundle-unit-error" message={fields.unitId} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bundle-status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(value) =>
                    value && setStatus(value as ProductStatus)
                  }
                  items={PRODUCT_STATUS_LABELS}
                  disabled={isEdit}
                >
                  <SelectTrigger id="bundle-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRODUCT_STATUSES.map((value) => (
                      <SelectItem key={value} value={value}>
                        {PRODUCT_STATUS_LABELS[value]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="bundle-barcode">Barcode</Label>
              <Input
                id="bundle-barcode"
                value={barcode}
                onChange={(event) => setBarcode(event.target.value)}
                maxLength={50}
                className="font-mono"
                aria-invalid={Boolean(fields.barcode)}
              />
              <FieldError id="bundle-barcode-error" message={fields.barcode} />
            </div>
          </section>

          <section className="space-y-3 rounded-lg border p-4">
            <h3 className="text-sm font-medium">Pricing</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="bundle-sale">Sale price (AED)</Label>
                <Input
                  id="bundle-sale"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={salePrice}
                  onChange={(event) => setSalePrice(event.target.value)}
                  placeholder="0.00"
                  aria-invalid={Boolean(fields.salePrice)}
                  className="text-right font-mono"
                />
                <FieldError id="bundle-sale-error" message={fields.salePrice} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bundle-vat">VAT %</Label>
                <Input
                  id="bundle-vat"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={100}
                  step="0.01"
                  value={vatRate}
                  onChange={(event) => setVatRate(event.target.value)}
                  aria-invalid={Boolean(fields.vatRate)}
                  className="text-right font-mono"
                />
                <FieldError id="bundle-vat-error" message={fields.vatRate} />
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-lg border p-4">
            <h3 className="text-sm font-medium">Parts</h3>
            <div className="overflow-x-auto rounded-lg border">
              <Table className="min-w-[380px]">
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
                    <TableRow key={row.productId}>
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
                              setQty(row.productId, event.target.value)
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
                          onClick={() =>
                            setRows((prev) =>
                              prev.filter((p) => p.productId !== row.productId),
                            )
                          }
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
                        No parts yet. Add them below.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
            <AsyncSearchableSelect<ProductOption>
              aria-label="Add a part"
              value={null}
              onChange={addPart}
              search={searchPartProducts}
              placeholder="+ Add a part"
              searchPlaceholder="Search name, code or barcode…"
              emptyText="No matching stock products"
              allowClear={false}
              disabled={pending}
            />
            <div className="space-y-2">
              <Label htmlFor="bundle-extra">
                Default extra cost per bundle (AED){" "}
                <span className="text-muted-foreground font-normal">
                  labour, packaging
                </span>
              </Label>
              <Input
                id="bundle-extra"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={extra}
                onChange={(event) => setExtra(event.target.value)}
                placeholder="0.00"
                aria-invalid={Boolean(fields.defaultExtraCostPerUnit)}
                className="max-w-40 text-right font-mono"
              />
              <FieldError
                id="bundle-extra-error"
                message={fields.defaultExtraCostPerUnit}
              />
            </div>
          </section>
        </fieldset>
      </div>

      <MasterFormFooter
        submitLabel={isEdit ? "Save changes" : "Add bundle"}
        pending={pending}
      />
    </form>
  );
}
