"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  FieldError,
  FormErrorSummary,
} from "@/components/master/form-error-summary";
import { MasterFormFooter } from "@/components/master/master-form-footer";
import { MasterFormSheet } from "@/components/master/master-form-sheet";
import { SearchableSelect } from "@/components/shared/searchable-select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { groupPathOptions } from "@/features/product-groups/group-options";
import type { ProductGroup } from "@/features/product-groups/types";
import { createProduct } from "@/features/products/actions";
import { DEFAULT_VAT_RATE } from "@/features/products/constants";
import type { Unit } from "@/features/units/types";
import { groupErrors } from "@/lib/mutation";

import { getPartInfo } from "./actions";

type Field =
  "name" | "productGroupId" | "unitId" | "salePrice" | "vatRate" | "barcode";

const FIELD_MATCHERS: ReadonlyArray<readonly [Field, RegExp]> = [
  ["barcode", /^barcode\b|\bbarcode\b/i],
  ["name", /^name\b|named ".*" already exists/i],
  ["productGroupId", /^productGroupId\b|product group/i],
  ["unitId", /^unitId\b|\bunit\b/i],
  ["salePrice", /^salePrice\b/i],
  ["vatRate", /^vatRate\b/i],
];

const MONEY = /^\d+(\.\d{1,2})?$/;

export interface CreatedBundle {
  id: string;
  code: string;
  name: string;
  unit: string | null;
  salePrice: number | undefined;
}

/** Quick-create of a bundle product (type fixed). Selected by the caller. */
export function BundleProductDrawer({
  open,
  onOpenChange,
  groups,
  units,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: ProductGroup[];
  units: Unit[];
  onCreated: (product: CreatedBundle) => void;
}) {
  const [name, setName] = useState("");
  const [groupId, setGroupId] = useState<string | null>(
    () =>
      groups.find((group) => /^gift & bundle items$/i.test(group.name.trim()))
        ?.id ?? null,
  );
  const [unitId, setUnitId] = useState<string | null>(null);
  const [salePrice, setSalePrice] = useState("");
  const [vatRate, setVatRate] = useState(String(DEFAULT_VAT_RATE));
  const [barcode, setBarcode] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const { fields, general } = groupErrors<Field>(errors, FIELD_MATCHERS);

  const groupOptions = useMemo(() => groupPathOptions(groups), [groups]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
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
    setErrors(problems);
    if (problems.length > 0 || !groupId || !unitId) return;
    const price = salePrice.trim() ? Number(salePrice) : 0;
    startTransition(async () => {
      try {
        const result = await createProduct({
          name,
          productGroupId: groupId,
          type: "bundle",
          unitId,
          barcode,
          salePrice: price,
          vatRate: vatRate.trim() ? Number(vatRate) : 0,
          minStock: null,
          reorderLevel: null,
          maxStock: null,
          status: "active",
          notes: "",
        });
        if (!result) return; // Redirected to sign in.
        if (!result.ok || !result.id) {
          setErrors(
            result.ok ? ["Couldn't read the new product."] : result.messages,
          );
          return;
        }
        const info = await getPartInfo(result.id);
        if (result.message) toast.success(result.message);
        onCreated({
          id: result.id,
          code: info.code ?? "",
          name: info.name ?? name.trim(),
          unit:
            info.unit ??
            units.find((unit) => unit.id === unitId)?.symbol ??
            null,
          salePrice: info.salePrice ?? price,
        });
        setName("");
        setSalePrice("");
        setBarcode("");
        setErrors([]);
        onOpenChange(false);
      } catch {
        setErrors([
          "Couldn't reach the app. Check your connection and try again.",
        ]);
      }
    });
  }

  return (
    <MasterFormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Create bundle product"
      description="Type is Bundle. Add its parts after it is created."
    >
      <form
        onSubmit={submit}
        className="flex min-h-0 flex-1 flex-col"
        noValidate
      >
        <div className="flex-1 space-y-4 overflow-y-auto px-4">
          <FormErrorSummary messages={general} />
          <div className="space-y-2">
            <Label htmlFor="bp-name">
              Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="bp-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={Boolean(fields.name)}
              maxLength={200}
            />
            <FieldError id="bp-name-error" message={fields.name} />
          </div>
          <div className="space-y-2">
            <Label>
              Product group <span className="text-destructive">*</span>
            </Label>
            <SearchableSelect
              value={groupId}
              onChange={setGroupId}
              options={groupOptions}
              placeholder="Pick a group"
              emptyText="No matching groups"
              allowClear={false}
            />
            <FieldError id="bp-group-error" message={fields.productGroupId} />
          </div>
          <div className="space-y-2">
            <Label>
              Unit <span className="text-destructive">*</span>
            </Label>
            <SearchableSelect
              value={unitId}
              onChange={setUnitId}
              options={units.map((unit) => ({
                value: unit.id,
                label: unit.symbol,
                description: unit.name,
              }))}
              placeholder="Pick a unit"
              emptyText="No matching units"
              allowClear={false}
            />
            <FieldError id="bp-unit-error" message={fields.unitId} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="bp-price">Sale price (AED)</Label>
              <Input
                id="bp-price"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={salePrice}
                onChange={(event) => setSalePrice(event.target.value)}
                aria-invalid={Boolean(fields.salePrice)}
                className="text-right font-mono"
                placeholder="0.00"
              />
              <FieldError id="bp-price-error" message={fields.salePrice} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bp-vat">VAT %</Label>
              <Input
                id="bp-vat"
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
              <FieldError id="bp-vat-error" message={fields.vatRate} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="bp-barcode">Barcode</Label>
            <Input
              id="bp-barcode"
              value={barcode}
              onChange={(event) => setBarcode(event.target.value)}
              aria-invalid={Boolean(fields.barcode)}
              maxLength={50}
            />
            <FieldError id="bp-barcode-error" message={fields.barcode} />
          </div>
        </div>
        <MasterFormFooter submitLabel="Create" pending={pending} />
      </form>
    </MasterFormSheet>
  );
}
