# Frontend Audit (read-only)

Static read of the code. Nothing was run, and no source file was changed. Print layout and the backend PDFs were not inspected.

## 1. Inventory

| Check                | State | Evidence                                        | Note                                                                                                                                                                                                                                                                                        |
| -------------------- | ----- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| git log -40          | done  | HEAD e1d62be; 31 commits                        | Messages are vague ("added", "thamar-padar").                                                                                                                                                                                                                                               |
| git status           | done  | only `.claude/` untracked                       | Tree otherwise clean.                                                                                                                                                                                                                                                                       |
| Sidebar to route     | done  | src/config/nav.ts                               | 8 masters, 12 transactions, 3 inventory, 5 reports, 3 admin, plus Dashboard.                                                                                                                                                                                                                |
| src/features folders | done  | 25 folders                                      | accounts, auth, bundling, cash-handovers, cash-payments, cash-receipts, cheques, company, dashboard, locations, opening-balances, opening-stock, parties, product-groups, products, purchase-invoices, reports, returns, roles, sales-invoices, stock, stock-counts, units, users, vouchers |
| Master pattern       | done  | src/components/master/                          | Table, toolbar, form sheet, pagination, states, delete dialog.                                                                                                                                                                                                                              |
| Voucher pattern      | done  | src/components/voucher/, src/features/vouchers/ | Config-driven list, form, view and PDF proxy.                                                                                                                                                                                                                                               |
| Activity panel       | done  | src/components/activity/activity-panel.tsx      | Also activity-sheet.tsx.                                                                                                                                                                                                                                                                    |
| Env vars             | done  | src/lib/api.ts:14; .env.example                 | Only API_BASE_URL, server-only. Matches CLAUDE.md.                                                                                                                                                                                                                                          |

## 2. Contradictions with CLAUDE.md

| Check                    | State   | Evidence                                   | Note                                                               |
| ------------------------ | ------- | ------------------------------------------ | ------------------------------------------------------------------ |
| Reference Receipts       | partial | nav.ts; transactions/reference-receipts/*  | Built and in the sidebar, but not listed in CLAUDE.md Status.      |
| Stock Transfers          | partial | no features/ folder or route               | Commit messages claim "stock-transfer"; CLAUDE.md says none exist. |
| Old route cash-receipt   | partial | transactions/cash-receipt/page.tsx         | Redirect only; harmless.                                           |
| Hooks and config folders | partial | src/hooks/, src/config/nav.ts              | Not named in "Where things live".                                  |
| Mock notifications       | partial | components/shell/notifications-menu.tsx:16 | Mock list with no Demo badge.                                      |
| Mock favourites          | partial | hooks/use-favourites.ts:45                 | Local pins; comment calls them "mock".                             |
| Reports "Planned"        | partial | 5 reports built                            | CLAUDE.md Status is stale.                                         |
| Everything else          | done    | n/a                                        | No other contradiction found.                                      |

## 3. Checks

### a) Sales Invoice form

| Check                      | State   | Evidence                                                                     | Note                                                                |
| -------------------------- | ------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Line discount amount       | done    | sales-invoice-form.tsx:122-143, 715, 806                                     | Per-line amount; needs sales:discount.                              |
| Discount percent           | missing | form has `discount` and `vatRate` only                                       | No % input on discount.                                             |
| Invoice-level discount     | missing | no such field; totals read-only                                              | Gross, Discount, Taxable, Tax, Net are sums of lines.               |
| VAT preview after discount | done    | form:125-128                                                                 | vat = (qty x rate - discount) x vatRate%.                           |
| Pay-now section            | done    | form:903+                                                                    | Method, account, amount, cheque fields; cash customer forces it on. |
| Print links                | done    | features/vouchers/view/voucher-view.tsx:199,213; api/sales-invoices/[id]/pdf | Print and Download PDF on the view page only.                       |

### b) VAT-less invoice

| Check                  | State   | Evidence                                     | Note                             |
| ---------------------- | ------- | -------------------------------------------- | -------------------------------- |
| Non-VAT screen or kind | missing | no kind or toggle in features/sales-invoices | Only per-line VAT % (0 allowed). |

### c) Sales Return

| Check                            | State   | Evidence                                             | Note                                                                             |
| -------------------------------- | ------- | ---------------------------------------------------- | -------------------------------------------------------------------------------- |
| Starts from invoice              | done    | features/returns/return-form.tsx:58-100; `?invoice=` | Invoice picker, optionally narrowed by customer.                                 |
| Starts from product search       | missing | return-form.tsx                                      | Invoice required; no product search.                                             |
| Settlement fields                | partial | return-refund.tsx                                    | Settled after save via cash refund or applying to a bill. No fields on the form. |
| Pending / confirm-receipt screen | missing | grep "confirm receipt" in returns: none              | `restock` is a per-line flag only.                                               |

### d) Print

| Check                            | State   | Evidence                                    | Note                                                                |
| -------------------------------- | ------- | ------------------------------------------- | ------------------------------------------------------------------- |
| Size selector                    | missing | vouchers/pdf-route.ts reads only `download` | No A4/A5/thermal option.                                            |
| Narration column on printed docs | partial | vouchers/api.ts:67,286                      | Line narration is in data; the PDF is backend-rendered, so unknown. |

### e) Cash Payment

| Check                     | State | Evidence                         | Note                                                      |
| ------------------------- | ----- | -------------------------------- | --------------------------------------------------------- |
| Line picker account types | done  | cash-payments/constants.ts:15-20 | supplier, party, expense, other. No cash, wallet or bank. |

### f) Staff, Cashier, Collected By

| Check                    | State       | Evidence                                             | Note                                                           |
| ------------------------ | ----------- | ---------------------------------------------------- | -------------------------------------------------------------- |
| Staff or Cashier screens | done (none) | no route or nav; only salesman report mentions staff | Removed as CLAUDE.md says.                                     |
| Collected By source      | done        | features/users/api.ts:27-31                          | GET /users/lookup?for=receipt\|payment; config `collectorFor`. |

### g) Reports

| Check          | State   | Evidence                                                                   | Note                                                        |
| -------------- | ------- | -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Report screens | done    | reports/: salesman-collections, ledger, day-book, cash-book, trial-balance | Accounting reports export csv/pdf via api/reports/[report]. |
| VAT report     | missing | not in nav or ACCOUNTING_REPORTS                                           | None.                                                       |
| Stock reports  | partial | Stock Summary and History under Inventory                                  | Not under Reports.                                          |

### h) Shipping copy and 5% VAT

| Check                        | State   | Evidence                                           | Note                                                                           |
| ---------------------------- | ------- | -------------------------------------------------- | ------------------------------------------------------------------------------ |
| Shipping-address copy button | missing | features/parties/party-form.tsx; grep "copy": none | Shipping addresses are entered by hand.                                        |
| Automatic 5% VAT pick        | partial | sales form:423; purchase form:290                  | Sales takes the product's vatRate. Purchase falls back to "5" with no product. |

### i) Routes, mock, dashboard

| Check                  | State   | Evidence                                                                                                                                                 | Note                                                        |
| ---------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Routes not in sidebar  | done    | Detail routes: [id], new, edit; api/*/pdf; cash-receipt redirect; masters/, transactions/, reports/, administration/ index pages; change-password; login | Lists only. All other pages are reachable from the sidebar. |
| Demo badges            | done    | income-expense, party-balances, supplier-balances cards                                                                                                  | Badge present on all three.                                 |
| Mock without badge     | partial | notifications-menu.tsx; use-favourites.ts                                                                                                                | No badge.                                                   |
| Dashboard real widgets | done    | cash-summary (getDashboardSummary), purchase-analysis (/dashboard/purchases), sales-analysis (/dashboard/sales)                                          | Live.                                                       |
| Dashboard demo widgets | done    | Income/Expense, Party Balances, Supplier Balances                                                                                                        | From features/dashboard/mock-data.ts.                       |
