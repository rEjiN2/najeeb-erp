"use client";

import { Loader2, Package, PowerOff, RotateCcw } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { toast } from "sonner";

import { MasterFormSheet } from "@/components/master/master-form-sheet";
import { MasterPageHeader } from "@/components/master/master-page-header";
import { MasterPagination } from "@/components/master/master-pagination";
import { MasterEmptyState } from "@/components/master/master-states";
import {
  MasterTable,
  type MasterColumn,
} from "@/components/master/master-table";
import { MasterToolbar } from "@/components/master/master-toolbar";
import { StatusBadge } from "@/components/master/status-badge";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ProductGroup } from "@/features/product-groups/types";
import { PRODUCT_STATUS_LABELS } from "@/features/products/types";
import type { Unit } from "@/features/units/types";
import { useMasterCrud } from "@/hooks/use-master-crud";
import { formatAmount } from "@/lib/format";

import {
  createBundleMaster,
  setBundleMasterStatus,
  updateBundleMaster,
} from "./actions";
import { BundleMasterForm } from "./bundle-master-form";
import {
  BUNDLE_MASTERS_DESCRIPTION,
  BUNDLE_MASTERS_TITLE,
} from "./constants";
import type {
  BundleMaster,
  BundleMasterFilters,
  BundleMasterInput,
  BundleMasterPage,
} from "./types";

const SEARCH_DEBOUNCE_MS = 300;

const STATUS_FILTER_ITEMS: Record<BundleMasterFilters["status"], string> = {
  all: "All statuses",
  ...PRODUCT_STATUS_LABELS,
};

function toSearch(filters: BundleMasterFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.page > 1) params.set("page", String(filters.page));
  const search = params.toString();
  return search ? `?${search}` : "";
}

export function BundleMastersPage({
  page,
  filters,
  groups,
  units,
  canManage,
}: {
  page: BundleMasterPage;
  filters: BundleMasterFilters;
  groups: ProductGroup[];
  units: Unit[];
  canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isNavigating, startNavigation] = useTransition();
  const [statusPending, startStatusChange] = useTransition();
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(searchTimer.current), []);

  function navigate(next: Partial<BundleMasterFilters>) {
    const url = `${pathname}${toSearch({ ...filters, page: 1, ...next })}`;
    startNavigation(() => router.replace(url, { scroll: false }));
  }

  const crud = useMasterCrud<BundleMaster, BundleMasterInput>({
    data: page.items,
    onSave: (values, editing) =>
      editing
        ? updateBundleMaster(editing.id, values)
        : createBundleMaster(values),
    // Bundles are never deleted, only deactivated (the menu says so).
    onDelete: async () => ({
      ok: false,
      messages: ["Bundles can't be deleted. Deactivate it instead."],
    }),
    server: {
      page: page.page,
      pageSize: page.pageSize,
      totalCount: page.total,
      onPageChange: (next) => navigate({ page: next }),
      query: filters.q,
      onQueryChange: (q) => {
        clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(
          () => navigate({ q: q.trim() }),
          SEARCH_DEBOUNCE_MS,
        );
      },
    },
  });

  function changeStatus(bundle: BundleMaster, status: BundleMaster["status"]) {
    startStatusChange(async () => {
      try {
        const result = await setBundleMasterStatus(bundle.id, status);
        if (!result) return; // redirected to /login
        if (result.ok) {
          if (result.message) toast.success(result.message);
        } else {
          toast.error(`Couldn't update ${bundle.code}`, {
            description: result.messages.join(" "),
          });
        }
      } catch {
        toast.error(
          "Couldn't reach the app. Check your connection and try again.",
        );
      }
    });
  }

  const columns: MasterColumn<BundleMaster>[] = [
    {
      key: "code",
      header: "Code",
      render: (bundle) => (
        <span className="text-muted-foreground font-mono text-sm">
          {bundle.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Name",
      render: (bundle) => (
        <div className="min-w-0 leading-tight">
          <p className="font-medium">{bundle.name}</p>
          {bundle.barcode ? (
            <p className="text-muted-foreground font-mono text-xs">
              {bundle.barcode}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "group",
      header: "Group",
      render: (bundle) => (
        <span className="text-sm">
          {groups.find((group) => group.id === bundle.productGroupId)?.name ??
            "—"}
        </span>
      ),
    },
    {
      key: "unit",
      header: "Unit",
      render: (bundle) => (
        <span className="font-mono text-sm">
          {units.find((unit) => unit.id === bundle.unitId)?.symbol ?? "—"}
        </span>
      ),
    },
    {
      key: "salePrice",
      header: "Sale Price",
      className: "text-right",
      render: (bundle) => (
        <span className="font-mono text-sm tabular-nums">
          {formatAmount(bundle.salePrice)}
        </span>
      ),
    },
    {
      key: "parts",
      header: "Parts",
      className: "text-right",
      render: (bundle) => (
        <span className="font-mono text-sm tabular-nums">
          {bundle.parts.length}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (bundle) => (
        <StatusBadge status={PRODUCT_STATUS_LABELS[bundle.status]} />
      ),
    },
  ];

  const isFiltered = filters.q !== "" || filters.status !== "all";
  const isEmpty = page.total === 0 && !isFiltered;

  return (
    <div className="space-y-6">
      <MasterPageHeader
        title={BUNDLE_MASTERS_TITLE}
        description={BUNDLE_MASTERS_DESCRIPTION}
        actionLabel={isEmpty || !canManage ? undefined : "Add Bundle"}
        onAction={crud.openCreate}
      />

      {isEmpty ? (
        canManage ? (
          <MasterEmptyState
            icon={Package}
            title="No bundles yet"
            description="Add a bundle like “Mixed Gift Box” with its parts and a sale price."
            actionLabel="Add Bundle"
            onAction={crud.openCreate}
          />
        ) : (
          <div className="text-muted-foreground flex min-h-40 items-center justify-center rounded-lg border border-dashed text-sm">
            No bundles have been added yet.
          </div>
        )
      ) : (
        <>
          <MasterToolbar
            value={crud.query}
            onChange={crud.setQuery}
            placeholder="Search name, code or barcode..."
          >
            {isNavigating || statusPending ? (
              <Loader2
                className="text-muted-foreground size-4 animate-spin"
                aria-label="Loading"
              />
            ) : null}
            <div className="flex flex-col gap-2 sm:ml-auto sm:flex-row">
              <Select
                value={filters.status}
                onValueChange={(value) =>
                  value &&
                  navigate({ status: value as BundleMasterFilters["status"] })
                }
                items={STATUS_FILTER_ITEMS}
              >
                <SelectTrigger
                  className="sm:w-36"
                  aria-label="Filter by status"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS_FILTER_ITEMS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </MasterToolbar>

          <MasterTable
            columns={columns}
            rows={crud.rows}
            getId={(bundle) => bundle.id}
            collapsedIds={crud.collapsedIds}
            onToggleExpand={crud.toggleExpand}
            onEdit={crud.openEdit}
            onDelete={crud.requestDelete}
            deleteDisabledReason={() =>
              "Deactivate a bundle instead of deleting it"
            }
            extraActions={(bundle) =>
              !canManage ? null : bundle.status === "active" ? (
                <DropdownMenuItem
                  onClick={() => changeStatus(bundle, "inactive")}
                  disabled={statusPending}
                >
                  <PowerOff /> Deactivate
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onClick={() => changeStatus(bundle, "active")}
                  disabled={statusPending}
                >
                  <RotateCcw /> Reactivate
                </DropdownMenuItem>
              )
            }
            canModify={canManage}
            busy={isNavigating}
            emptyMessage="No bundles match these filters."
          />

          {page.total > 0 ? (
            <MasterPagination
              page={crud.page}
              pageCount={crud.pageCount}
              totalItems={crud.totalCount}
              pageSize={crud.pageSize}
              onPageChange={crud.setPage}
            />
          ) : null}
        </>
      )}

      <MasterFormSheet
        open={crud.isFormOpen}
        onOpenChange={(open) => {
          if (!open) crud.closeForm();
        }}
        title={
          crud.editing ? `Edit Bundle ${crud.editing.code}` : "Add Bundle"
        }
        description="The code is generated when you save."
      >
        <BundleMasterForm
          key={crud.editing?.id ?? "new"}
          initialValue={crud.editing}
          groups={groups}
          units={units}
          onSubmit={crud.submit}
        />
      </MasterFormSheet>
    </div>
  );
}
