import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatQty, historyHref } from "@/features/stock/constants";
import { formatAmount } from "@/lib/format";

import type { BundlingDetail, BundlingSource } from "./types";

const SOURCE_PATHS: Record<string, [label: string, path: string]> = {
  "purchase-invoice": [
    "Purchase invoice",
    "/accounting-inventory/transactions/purchase-invoices",
  ],
  bundling: ["Bundling", "/accounting-inventory/transactions/bundling"],
  "opening-stock": [
    "Opening stock",
    "/accounting-inventory/transactions/opening-stock",
  ],
};

/** Each voucher the stock came from. Only the number is known, so the link
 * opens that list searched for it (all dates). */
function Sources({ sources }: { sources?: BundlingSource[] }) {
  if (!sources?.length) return <span className="text-muted-foreground">—</span>;
  return (
    <ul className="space-y-0.5 text-xs">
      {sources.map((source, index) => {
        const known = SOURCE_PATHS[source.sourceType];
        const label = known?.[0] ?? source.sourceType;
        return (
          <li key={`${source.sourceType}-${source.sourceNo}-${index}`}>
            {known && source.sourceNo ? (
              <Link
                href={`${known[1]}?${new URLSearchParams({ range: "all", q: source.sourceNo })}`}
                className="hover:underline"
              >
                {label} {source.sourceNo}
              </Link>
            ) : (
              <span>
                {label} {source.sourceNo ?? ""}
              </span>
            )}{" "}
            <span className="text-muted-foreground font-mono tabular-nums">
              · {formatQty(source.qty)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** The view page's body: the recipe as it was when posted, the parts moved
 * and (with products:view-cost) the cost per bundle. */
export function BundlingParts({ detail }: { detail: BundlingDetail }) {
  const { components, extraCostPerUnit } = detail.recipeSnapshot;
  const showCost = detail.costPerUnit !== undefined;
  const direction = detail.mode === "bundle" ? "Used" : "Returned";
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Parts ({components.length})</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Part</TableHead>
              <TableHead className="text-right">Per bundle</TableHead>
              <TableHead className="text-right">{direction}</TableHead>
              <TableHead>Source</TableHead>
              {showCost ? (
                <TableHead className="text-right">Unit cost</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {components.map((part) => (
              <TableRow key={part.productId}>
                <TableCell>
                  {part.productName ? (
                    <Link
                      href={historyHref(part.productId, detail.location.id)}
                      className="hover:underline"
                    >
                      {part.productName}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground italic">
                      Unknown product
                    </span>
                  )}
                  <span className="text-muted-foreground block font-mono text-xs">
                    {part.productCode}
                  </span>
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatQty(part.qty)}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatQty(part.totalQty)}
                </TableCell>
                <TableCell>
                  <Sources sources={part.sources} />
                </TableCell>
                {showCost ? (
                  <TableCell className="text-right font-mono tabular-nums">
                    {part.unitCost !== undefined
                      ? formatAmount(part.unitCost)
                      : "—"}
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
          {showCost ? (
            <TableFooter>
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-muted-foreground text-right"
                >
                  Extra cost per bundle
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatAmount(extraCostPerUnit ?? 0)}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell colSpan={4} className="text-right font-medium">
                  Cost per bundle
                </TableCell>
                <TableCell className="text-right font-mono font-semibold tabular-nums">
                  {formatAmount(detail.costPerUnit ?? 0)}
                </TableCell>
              </TableRow>
            </TableFooter>
          ) : null}
        </Table>
        {detail.bundleSources?.length ? (
          <div className="mt-3 text-sm">
            <p className="text-muted-foreground mb-1 text-xs">
              Bundles came from
            </p>
            <Sources sources={detail.bundleSources} />
          </div>
        ) : null}
        {detail.mode === "bundle" ? (
          <p className="text-muted-foreground mt-3 text-xs">
            {detail.updateBundlePurchasePrice
              ? "The bundle's purchase price was set to this cost."
              : "The bundle's purchase price was left as it was."}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
