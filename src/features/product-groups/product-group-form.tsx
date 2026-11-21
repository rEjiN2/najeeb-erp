"use client";

import { useState, useTransition, type FormEvent } from "react";

import {
  FieldError,
  FormErrorSummary,
} from "@/components/master/form-error-summary";
import { GeneratedCode } from "@/components/master/generated-code";
import { MasterFormFooter } from "@/components/master/master-form-footer";
import { SearchableSelect } from "@/components/shared/searchable-select";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Unit } from "@/features/units/types";
import { groupErrors, type MutationResult } from "@/lib/mutation";
import { getDescendantIds } from "@/lib/tree";

import type { ProductGroup, ProductGroupInput } from "./types";

const getParentId = (group: ProductGroup) => group.parentId;

type ProductGroupField =
  "name" | "parentId" | "defaultUnitId" | "allowedUnitIds";

// Backend messages → field. "Parent product group … not found", "…circular
// parent reference" and class-validator's "under must be…" belong to the
// "Under" picker; class-validator text starts with the property name.
// "defaultUnitId must be one of allowedUnitIds" is about the default unit.
// Code is backend-generated, so any code error stays form-level.
const FIELD_MATCHERS = [
  ["defaultUnitId", /^defaultUnitId\b/i],
  ["allowedUnitIds", /^allowedUnitIds\b/i],
  ["parentId", /parent|circular|^under\b/i],
  ["name", /^name\b/i],
] as const;

interface ProductGroupFormProps {
  allGroups: ProductGroup[];
  units: Unit[];
  initialValue: ProductGroup | null;
  onSubmit: (values: ProductGroupInput) => Promise<MutationResult>;
}

export function ProductGroupForm({
  allGroups,
  units,
  initialValue,
  onSubmit,
}: ProductGroupFormProps) {
  const [name, setName] = useState(initialValue?.name ?? "");
  const [parentId, setParentId] = useState<string | null>(
    initialValue?.parentId ?? null,
  );
  const [defaultUnitId, setDefaultUnitId] = useState<string | null>(
    initialValue?.defaultUnitId ?? null,
  );
  const [allowedUnitIds, setAllowedUnitIds] = useState<string[]>(
    initialValue?.allowedUnitIds ?? [],
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  const { fields: fieldErrors, general: generalErrors } =
    groupErrors<ProductGroupField>(errors, FIELD_MATCHERS);

  const excludedIds = initialValue
    ? new Set([
        initialValue.id,
        ...getDescendantIds(allGroups, getParentId, initialValue.id),
      ])
    : new Set<string>();

  const parentOptions = allGroups
    .filter((group) => !excludedIds.has(group.id))
    .map((group) => ({ value: group.id, label: group.name }));

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const values: ProductGroupInput = {
      name: name.trim(),
      parentId,
      defaultUnitId,
      allowedUnitIds,
    };

    startTransition(async () => {
      const result = await onSubmit(values);
      setErrors(result.ok ? [] : result.messages);
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-1 flex-col overflow-hidden"
    >
      <fieldset
        disabled={pending}
        className="min-w-0 flex-1 space-y-4 overflow-y-auto p-4"
      >
        <FormErrorSummary messages={generalErrors} />

        <GeneratedCode code={initialValue?.code ?? null} />

        <div className="space-y-2">
          <Label htmlFor="product-group-name">Name</Label>
          <Input
            id="product-group-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={
              fieldErrors.name ? "product-group-name-error" : undefined
            }
            required
          />
          <FieldError
            id="product-group-name-error"
            message={fieldErrors.name}
          />
        </div>

        <div className="space-y-2">
          <Label>Under</Label>
          <SearchableSelect
            value={parentId}
            onChange={setParentId}
            options={parentOptions}
            placeholder="Top-level group (no parent)"
            emptyText="No matching product groups"
            disabled={pending}
          />
          <FieldError
            id="product-group-parent-error"
            message={fieldErrors.parentId}
          />
        </div>

        <div className="space-y-2">
          <Label>Allowed units</Label>
          <p className="text-muted-foreground text-xs">
            Leave all unticked to allow any unit.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {units.map((unit) => (
              <Label
                key={unit.id}
                className="flex items-center gap-2 font-normal"
              >
                <Checkbox
                  checked={allowedUnitIds.includes(unit.id)}
                  onCheckedChange={(checked) =>
                    setAllowedUnitIds((current) =>
                      checked === true
                        ? [...current, unit.id]
                        : current.filter((id) => id !== unit.id),
                    )
                  }
                />
                {unit.symbol}
                <span className="text-muted-foreground text-xs">
                  {unit.name}
                </span>
              </Label>
            ))}
          </div>
          <FieldError
            id="product-group-allowed-error"
            message={fieldErrors.allowedUnitIds}
          />
        </div>

        <div className="space-y-2">
          <Label>Default unit</Label>
          <SearchableSelect
            value={defaultUnitId}
            onChange={setDefaultUnitId}
            options={units
              .filter(
                (unit) =>
                  allowedUnitIds.length === 0 ||
                  allowedUnitIds.includes(unit.id),
              )
              .map((unit) => ({
                value: unit.id,
                label: unit.symbol,
                description: unit.name,
              }))}
            placeholder="No default unit"
            emptyText="No matching units"
            disabled={pending}
          />
          <FieldError
            id="product-group-default-unit-error"
            message={fieldErrors.defaultUnitId}
          />
        </div>
      </fieldset>

      <MasterFormFooter
        submitLabel={initialValue ? "Save changes" : "Add product group"}
        pending={pending}
      />
    </form>
  );
}
