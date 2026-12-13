import type { PrintSize, PrintType } from "@/features/vouchers/print-sizes";

// Mirrors the backend's company module (company.service.ts CompanySettingsView,
// dto/update-company-settings.dto.ts). Dates arrive as ISO strings.

export const COMPANY_TEXT_FIELDS = [
  "legalName",
  "tradeName",
  "addressLine1",
  "addressLine2",
  "city",
  "country",
  "phone",
  "email",
  "website",
  "trn",
  "currencyCode",
  "receiptFooterText",
  "referenceReceiptHeaderText",
  "nonVatHeaderText",
] as const;
export type CompanyTextField = (typeof COMPANY_TEXT_FIELDS)[number];

/** GET /company and PUT /company response. */
export interface CompanyProfile extends Record<
  CompanyTextField,
  string | null
> {
  id: string;
  legalName: string;
  currencyCode: string;
  /** Fetch the image through GET /files/:id. */
  logo: { id: string; url: string } | null;
  allowSelfApproval: boolean;
  /** Stock postings may take a product+location below zero. Off by default. */
  allowNegativeStock?: boolean;
  /** Feature switches; bundleMaster shows Masters > Bundles and Bundle Test. */
  features?: { bundleMaster: boolean };
  /** Default print size per document type. */
  printDefaults?: Partial<Record<PrintType, PrintSize>>;
  /** Handover defaults: where cash (cash/wallet) and cheques are received. */
  defaultCashInHandAccountId: string | null;
  defaultChequesInHandAccountId: string | null;
  /** Pays handover expense claims when the salesman has no cash in hand. */
  defaultPettyCashAccountId: string | null;
  updatedBy: { id: string; name: string } | null;
  updatedAt: string | null;
}

/** PUT body: the whole profile. Blank optional fields are cleared. */
export type CompanyProfileInput = Record<CompanyTextField, string> & {
  logoFileRef: string | null;
  /** Sent back unchanged: the PUT turns an omitted one off. */
  allowSelfApproval: boolean;
  allowNegativeStock: boolean;
  features: { bundleMaster: boolean };
  printDefaults: Partial<Record<PrintType, PrintSize>>;
  defaultCashInHandAccountId: string | null;
  defaultChequesInHandAccountId: string | null;
  defaultPettyCashAccountId: string | null;
};

/** POST /files/upload response. */
export interface StoredFile {
  id: string;
  url: string;
  originalName: string;
  mimeType: string;
  size: number;
}
