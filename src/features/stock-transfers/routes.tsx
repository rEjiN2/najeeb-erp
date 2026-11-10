import "server-only";

import { notFound } from "next/navigation";

import { VoucherToolbar } from "@/components/voucher/voucher-toolbar";
import { getServerSession } from "@/features/auth/session";
import { LoadFailure } from "@/features/vouchers/load-failure";
import { isMissing } from "@/features/vouchers/routes";
import {
  ManageForbidden,
  VoucherListHeading,
} from "@/features/vouchers/voucher-states";
import { uaeToday } from "@/lib/datetime";

import {
  canEditTransfer,
  canReceiveTransfer,
  type StockTransferAccess,
} from "./access";
import {
  getStockTransfer,
  getStockTransfers,
  getTransferLocations,
} from "./api";
import {
  STOCK_TRANSFER_CONFIG as config,
  STOCK_TRANSFERS_PATH,
  stockTransferPath,
} from "./constants";
import {
  parseStockTransferFilters,
  toStockTransferSearch,
} from "./filters";
import { StockTransferForm } from "./stock-transfer-form";
import { StockTransferList } from "./stock-transfer-list";
import { StockTransferReceive } from "./stock-transfer-receive";
import { StockTransferView } from "./stock-transfer-view";

type SearchParams = Record<string, string | string[] | undefined>;

const header = (title: string) => (
  <VoucherToolbar
    title={title}
    back={{ href: STOCK_TRANSFERS_PATH, label: config.title }}
  />
);

/** Only decides what the UI offers: the backend checks each permission. */
async function getAccess(): Promise<StockTransferAccess> {
  const session = await getServerSession();
  const permissions = session?.user.permissions ?? [];
  return {
    canCreate: permissions.includes("stock-transfers:create"),
    canReceive: permissions.includes("stock-transfers:receive"),
    canCancel: permissions.includes("stock-transfers:cancel"),
    userId: session?.user.id ?? "",
    isAdmin: session?.user.role.name.toLowerCase() === "admin",
    scoped: session?.user.dataScope === "own",
    locationIds: session?.user.allowedLocationIds ?? [],
  };
}

export async function StockTransferListRoute({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const filters = parseStockTransferFilters(searchParams);
  const [page, access, locations] = await Promise.all([
    getStockTransfers(filters),
    getAccess(),
    getTransferLocations(),
  ]);
  if (!page.ok) {
    return (
      <LoadFailure
        failure={page}
        returnTo={`${STOCK_TRANSFERS_PATH}${toStockTransferSearch(filters)}`}
        subject="stock transfers"
        header={<VoucherListHeading config={config} />}
      />
    );
  }
  return (
    <StockTransferList
      page={page.data}
      filters={filters}
      access={access}
      locations={locations.ok ? locations.data.to : null}
    />
  );
}

export async function StockTransferNewRoute() {
  const title = "New Stock Transfer";
  const access = await getAccess();
  if (!access.canCreate) {
    return <ManageForbidden config={config} title={title} action="create" />;
  }
  const locations = await getTransferLocations();
  if (!locations.ok) {
    return (
      <LoadFailure
        failure={locations}
        returnTo={`${STOCK_TRANSFERS_PATH}/new`}
        subject="locations"
        header={header(title)}
      />
    );
  }
  return (
    <StockTransferForm
      today={uaeToday()}
      fromLocations={locations.data.from}
      toLocations={locations.data.to}
    />
  );
}

export async function StockTransferDetailRoute({
  id,
  searchParams,
}: {
  id: string;
  searchParams: SearchParams;
}) {
  const [detail, access] = await Promise.all([
    getStockTransfer(id),
    getAccess(),
  ]);
  if (!detail.ok) {
    if (isMissing(detail)) notFound();
    return (
      <LoadFailure
        failure={detail}
        returnTo={stockTransferPath(id)}
        subject="this stock transfer"
        header={header(config.singular)}
      />
    );
  }
  return (
    <StockTransferView
      detail={detail.data}
      access={access}
      justSaved={searchParams.saved === "1"}
    />
  );
}

export async function StockTransferEditRoute({ id }: { id: string }) {
  const title = "Edit Stock Transfer";
  const access = await getAccess();
  if (!access.canCreate) {
    return <ManageForbidden config={config} title={title} action="edit" />;
  }
  const [detail, locations] = await Promise.all([
    getStockTransfer(id),
    getTransferLocations(),
  ]);
  for (const result of [detail, locations]) {
    if (!result.ok) {
      if (isMissing(result)) notFound();
      return (
        <LoadFailure
          failure={result}
          returnTo={`${stockTransferPath(id)}/edit`}
          subject="this stock transfer"
          header={header(title)}
        />
      );
    }
  }
  if (!detail.ok || !locations.ok) return null;
  const transfer = detail.data;
  // Only the sender (or an admin), and only while in transit.
  if (!canEditTransfer(access, transfer)) {
    return (
      <StockTransferView detail={transfer} access={access} justSaved={false} />
    );
  }
  return (
    <StockTransferForm
      today={uaeToday()}
      fromLocations={locations.data.from}
      toLocations={locations.data.to}
      existing={{
        id,
        voucherNo: transfer.voucherNo,
        date: transfer.date,
        fromLocationId: transfer.from.id,
        toLocationId: transfer.to.id,
        comments: transfer.comments ?? "",
        lines: transfer.lines,
      }}
    />
  );
}

export async function StockTransferReceiveRoute({ id }: { id: string }) {
  const title = "Receive Stock Transfer";
  const [detail, access] = await Promise.all([
    getStockTransfer(id),
    getAccess(),
  ]);
  if (!detail.ok) {
    if (isMissing(detail)) notFound();
    return (
      <LoadFailure
        failure={detail}
        returnTo={`${stockTransferPath(id)}/receive`}
        subject="this stock transfer"
        header={header(title)}
      />
    );
  }
  // Not receivable by this user (or already done): the read-only view.
  if (!canReceiveTransfer(access, detail.data)) {
    return (
      <StockTransferView
        detail={detail.data}
        access={access}
        justSaved={false}
      />
    );
  }
  return <StockTransferReceive detail={detail.data} />;
}
