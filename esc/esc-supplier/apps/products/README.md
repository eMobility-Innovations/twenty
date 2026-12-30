# ESC Supplier — Products: the supplier products module of the supplier CRM

One module for the products that suppliers offer under our SKUs, as its own Twenty App next to the core app.
It owns the `supplierProduct` object — what one supplier offers under one of our SKUs, with its cost — its relation
to the core `supplier`, and its views.
Module contract: [`../../AGENTS.md`](../../AGENTS.md). Redmine: #28117 (umbrella #27542).

Field names follow the PIM Atlas model `SourceProduct` (`external_id` = `supplierCode`, `name`, `cost`, currency),
so one row is kept per supplier and supplier code. The app has not yet been applied to the CRM.

## supplierProduct fields

| Field | Type | Meaning |
|---|---|---|
| `name` (built-in) | text | The product name at the supplier |
| `supplierCode` | text | The supplier's own product code; when the supplier has no code of its own, our SKU is written here |
| `sku` | text | Our SKU |
| `cost` | currency | What the supplier charges us for one unit |
| `costValidFrom` | date | The date from which this cost holds |
| `availabilityUnlimited` | boolean | Defaults to false. When true, ignore `availabilityQty`. |
| `availabilityQty` | number | Units the supplier says it has; empty means unknown |
| `shipsToCustomer` | select | Yes / No for this offer. Blank follows the supplier. If both are blank, direct shipping is unset. |
| `inStock` | select | Whether the supplier has it in stock; Yes / No / Unknown, default Unknown; for suppliers that give no quantity |
| `leadTimeDays` | number | Whole days from order to dispatch by the supplier |
| `priorityRank` | number | Which offer of one SKU is tried first: whole number, 1 or more, 1 = first; empty = not ranked. Ecom edits it, Member reads it. Twenty has no minimum on a number field, so the bound is kept by the writers |
| `rankIssue` | select | `DUPLICATE` or `MISSING`; written by twenty-ingest only, read-only for every role a person holds; empty = no problem |
| `atlasNeedsReview` | boolean | Written only by the PIM sync (Volkanos adapter): yes while the row is live here but its product is rejected in PIM Atlas. Atlas never revives a rejected product by itself (entirius/entirius-django-atlas#8), so Ecom restores it in Atlas by hand; the next full read (nightly) clears the flag. Default no |
| `productKey` | text, unique | The text `<the supplier's pimSupplierIdx>:<supplierCode>`; the one unique field, by which a CSV import finds an existing row |
| `notes` | text | Free text on this product |
| `archivedAt` | date-time | When this row went out of use; empty while in use |
| `supplier` | relation | The supplier this product is offered by (see the relation below) |
| `resupply` | select | Whether the supplier restocks this product: `UNLIMITED` (green), `LIMITED` (orange), `NONE` (red); empty = unknown. Kept by Ecom |
| `resupplyConfirmedAt` | date-time | When Ecom last confirmed `resupply` with the supplier; written by the **Confirm resupply** command; empty = never confirmed |
| `resupplyConfirmedBy` | relation | The workspace member who last confirmed it (see the relations below); written by the **Confirm resupply** command |
| `resupplyDue` | boolean | Yes while the confirmation is due; set nightly by twenty-ingest, cleared by **Confirm resupply**. Default no |

The object has no `source` field.

## Relations

- `supplierProduct.supplier` → core `supplier` (many-to-one, **SET_NULL**): the supplier this product is offered by;
  reverse field `productsRecords` on the core `supplier` (one-to-many). Both fields are declared in this module,
  and both leave with it. Deleting the supplier never deletes its products.
- `supplierProduct.resupplyConfirmedBy` → Twenty's standard `workspaceMember` (many-to-one, **SET_NULL**): who last
  confirmed resupply; reverse field `productsResupplyConfirmations` on `workspaceMember` (one-to-many). Both are
  declared in this module (`src/fields/`) and leave with it. Removing a member never removes a product.

## Views and navigation

| View | Filter | Columns |
|---|---|---|
| **Supplier products** | `archivedAt` is empty | name, supplier, supplierCode, sku, cost, costValidFrom, availabilityQty, inStock, leadTimeDays |
| **Products without a cost** | `cost` is empty **and** `archivedAt` is empty | name, supplier, supplierCode, sku, cost, costValidFrom |
| **Products without a key** | `productKey` is empty **and** `archivedAt` is empty | name, supplier, supplierCode, sku, cost, costValidFrom, productKey |
| **Archived supplier products** | `archivedAt` is not empty | name, supplier, supplierCode, sku, archivedAt |
| **Products needing Atlas review** | `atlasNeedsReview` is yes **and** `archivedAt` is empty | name, supplier, supplierCode, sku, cost |
| **Supplier products by SKU (ranked)** | `archivedAt` is empty; sorted by `sku`, then `priorityRank`, both ascending | name, supplier, sku, priorityRank, cost, leadTimeDays |
| **Rank problems** | `rankIssue` is not empty | name, supplier, sku, priorityRank, rankIssue |
| **Resupply claims due** | `resupplyDue` is yes **and** `archivedAt` is empty | name, supplier, supplierCode, sku, resupply, resupplyConfirmedAt, resupplyConfirmedBy |

One navigation menu item, **Supplier products**, opens the first view.

## Resupply: the monthly confirmation

Ecom records per product whether the supplier restocks it (`resupply`) and confirms that claim with the supplier
once a month (PURE resupply ask, 2026-12-17).

- **Nightly, twenty-ingest** sets `resupplyDue` = yes on every row whose `resupply` is set and whose
  `resupplyConfirmedAt` is empty or older than one calendar month. (That job lives in twenty-ingest, not here.)
- **Monthly, a Twenty Task for Ecom** links the **Resupply claims due** view.
- **Ecom** checks the rows with the suppliers, corrects `resupply` where it changed, selects the confirmed rows
  (one, several or "select all") and runs **Confirm resupply** from the command menu (also pinned as a button on
  the selection). For every selected row with a `resupply` value it writes `resupplyConfirmedAt` = now,
  `resupplyConfirmedBy` = the member running it and `resupplyDue` = no, then shows
  "Resupply confirmed for N products". Rows whose `resupply` is empty have nothing to confirm: they are left
  unchanged and counted as skipped in the same message.
- The command is a headless front component (`src/front-components/confirm-resupply.front-component.tsx`) behind a
  command-menu item (`src/command-menu-items/confirm-resupply.command-menu-item.ts`), shown on a supplier-product
  selection only to a role that may update supplier products (Ecom, Admin). It runs as the signed-in member, so the
  record timeline shows who confirmed. The payload is built by the pure `src/utils/resupply-confirmation.ts`.
- **None of the resupply fields feed PIM stock.** The PIM sync (Volkanos Atlas adapter) does not map them.

## Changing a price

A price is changed by editing the row, or by importing it again with the same `productKey`.
The row keeps its history: after a change, the record timeline shows the value before, who changed it, and when.
There is no second row for the same supplier and code.

## CSV import

The CSV has these columns (the headers the import dialog shows and matches on): `Name`, `Supplier code`,
`SKU`, `Cost / Amount`, `Cost / Currency`, `Cost valid from`, `Available quantity`, `In stock`,
`Lead time (days)`, `Product key`, `Supplier / PIM supplier idx`,
`Notes`. A header that is spelt differently can still be matched by hand in the dialog.

- `productKey` is the text `<the supplier's pimSupplierIdx>:<supplierCode>`, for example `pure-electric:ABC-123`
  (the idx is the supplier's slug in the PIM Atlas).
- Twenty's CSV import finds an existing row by a unique field and overwrites it. A re-import with the same
  `productKey` changes the price instead of adding a second row.
- A currency field has two columns: `Cost / Amount` takes the amount in normal units (12.50, not micros), and
  `Cost / Currency` takes the code (GBP, EUR, USD, CNY).
- `In stock` takes `YES`, `NO` or `UNKNOWN`; empty means UNKNOWN; the two number columns (`Available quantity`,
  `Lead time (days)`) take whole numbers, empty = unknown.
- The `Supplier / PIM supplier idx` column matches the row to the core supplier by `pimSupplierIdx`, which core
  keeps unique (since 26 Nov 2026). A supplier whose `pimSupplierIdx` is empty cannot be matched by an import
  until somebody fills it; its products can still be added by hand.
- When the supplier has no code of its own, our SKU is written in `supplierCode`.
- A row may be saved without a `productKey`: an empty key is stored as NULL, and any number of rows can be
  without one (checked on esc-supplier, 26 Nov 2026). Such a row is not overwritten by an import; the view
  "Products without a key" lists them.

## Archive, never remove

A row out of use gets `archivedAt` and stays. The view **Archived supplier products** lists these rows.

## Taking the module out of the workspace

The steps are in the module contract, [`../../AGENTS.md`](../../AGENTS.md). The object and its rows leave with
the app, so export them first if anyone still needs them.
