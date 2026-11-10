import { proxyVoucherPdf } from "@/features/vouchers/pdf-route";

/** GET /api/stock-transfers/:id/pdf[?download=1] — the transfer note; see proxyVoucherPdf. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return proxyVoucherPdf(request, {
    backendPath: "/stock-transfers",
    id,
    fallbackName: "stock-transfer.pdf",
  });
}
