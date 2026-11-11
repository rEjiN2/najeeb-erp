import type { Metadata } from "next";

import { SalesInvoiceNewRoute } from "@/features/sales-invoices/routes";

export const metadata: Metadata = {
  title: "New Non-VAT Invoice | ALA Dates",
};

export default function Page() {
  return <SalesInvoiceNewRoute kind="non_vat" />;
}
