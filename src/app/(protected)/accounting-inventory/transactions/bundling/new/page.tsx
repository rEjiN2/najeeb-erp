import type { Metadata } from "next";

import { BundlingNewRoute } from "@/features/bundling/routes";

export const metadata: Metadata = {
  title: "New Bundling | ALA Dates",
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { product } = await searchParams;
  return (
    <BundlingNewRoute
      product={typeof product === "string" && product ? product : undefined}
    />
  );
}
