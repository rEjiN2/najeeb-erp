/** Mirrors the backend's common/pdf/print-layout.ts. */
export const PRINT_SIZES = [
  "a4",
  "a5",
  "a6",
  "letter",
  "thermal80",
  "thermal58",
] as const;
export type PrintSize = (typeof PRINT_SIZES)[number];

export const PRINT_SIZE_LABELS: Record<PrintSize, string> = {
  a4: "A4",
  a5: "A5",
  a6: "A6",
  letter: "Letter",
  thermal80: "Thermal 80",
  thermal58: "Thermal 58",
};

/** Company "Print defaults" keys; a voucher's config picks one. */
export const PRINT_TYPES = [
  "receipt",
  "referenceReceipt",
  "taxInvoice",
  "nonVatInvoice",
  "other",
] as const;
export type PrintType = (typeof PRINT_TYPES)[number];

export const PRINT_TYPE_LABELS: Record<PrintType, string> = {
  receipt: "Receipt",
  referenceReceipt: "Reference receipt",
  taxInvoice: "Tax invoice",
  nonVatInvoice: "Non-VAT invoice",
  other: "Other",
};

export type PrintDefaults = Partial<Record<PrintType, PrintSize>>;

export function isPrintSize(value: unknown): value is PrintSize {
  return (PRINT_SIZES as readonly unknown[]).includes(value);
}
