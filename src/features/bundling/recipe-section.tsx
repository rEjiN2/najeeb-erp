"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { FormErrorSummary } from "@/components/master/form-error-summary";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatAmount } from "@/lib/format";

import { loadRecipe } from "./actions";
import { BUNDLING_PATH } from "./constants";
import type { Recipe } from "./types";

/**
 * A bundle's recipe, read-only. It is edited on the Bundling screen
 * (Transactions > Bundling), which saves it with the packing.
 */
export function RecipeSection({
  productId,
  canViewCost,
}: {
  productId: string;
  /** products:view-cost — the cost line is hidden without it. */
  canViewCost: boolean;
}) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    void loadRecipe(productId).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setErrors(result.messages);
        setState("failed");
        return;
      }
      setRecipe(result.recipe);
      setState("ready");
    });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const rows = recipe?.components ?? [];
  const partsCost = rows.reduce(
    (sum, row) => sum + row.qty * (row.unitCost ?? 0),
    0,
  );

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Recipe</h3>
        <Link
          href={`${BUNDLING_PATH}/new?product=${encodeURIComponent(productId)}`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Edit in Bundling
        </Link>
      </div>
      {state === "loading" ? (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin" /> Loading the recipe…
        </p>
      ) : state === "failed" ? (
        <FormErrorSummary messages={errors} title="Couldn't load the recipe" />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table className="min-w-[320px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Part</TableHead>
                  <TableHead className="w-36 text-right">
                    Qty per bundle
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.productId}>
                    <TableCell>
                      <span className="text-sm font-medium">
                        {row.name ?? "Unknown product"}
                      </span>
                      <span className="text-muted-foreground block font-mono text-xs">
                        {row.code}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm tabular-nums">
                      {row.qty}{" "}
                      <span className="text-muted-foreground">{row.unit}</span>
                    </TableCell>
                  </TableRow>
                ))}
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={2}
                      className="text-muted-foreground py-6 text-center text-sm"
                    >
                      No recipe yet. Add the parts in Bundling.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
          {recipe && canViewCost ? (
            <p className="text-sm">
              Parts{" "}
              <span className="font-mono font-medium tabular-nums">
                {formatAmount(partsCost)}
              </span>{" "}
              + extra{" "}
              <span className="font-mono font-medium tabular-nums">
                {formatAmount(recipe.extraCostPerUnit)}
              </span>{" "}
              ={" "}
              <span className="font-mono font-semibold tabular-nums">
                {formatAmount(partsCost + recipe.extraCostPerUnit)}
              </span>{" "}
              per bundle
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
