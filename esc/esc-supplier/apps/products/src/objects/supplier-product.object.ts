import { defineObject, FieldType } from 'twenty-sdk/define';

import {
  SUPPLIER_PRODUCT_ARCHIVED_AT_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_ATLAS_NEEDS_REVIEW_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_AVAILABILITY_QTY_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_COST_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_COST_VALID_FROM_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_IN_STOCK_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_LEAD_TIME_DAYS_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_PRIORITY_RANK_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_PRODUCT_KEY_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RANK_ISSUE_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_AT_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RESUPPLY_DUE_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RESUPPLY_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_SUPPLIER_CODE_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// What one supplier offers under one of our SKUs, at what cost (RM #28117).
// The product's name at the supplier is the built-in `name` field.
export default defineObject({
  universalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  nameSingular: 'supplierProduct',
  namePlural: 'supplierProducts',
  labelSingular: 'Supplier product',
  labelPlural: 'Supplier products',
  description: 'What one supplier offers under one of our SKUs',
  icon: 'IconPackage',
  fields: [
    {
      universalIdentifier: SUPPLIER_PRODUCT_SUPPLIER_CODE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'supplierCode',
      type: FieldType.TEXT,
      label: 'Supplier code',
      description:
        "The supplier's own product code; when the supplier has no code of its own, our SKU is written here",
      icon: 'IconBarcode',
      isNullable: true,
      isSearchable: true,
    },
    {
      universalIdentifier: SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'sku',
      type: FieldType.TEXT,
      label: 'SKU',
      description: 'Our SKU',
      icon: 'IconTag',
      isNullable: true,
      isSearchable: true,
    },
    {
      universalIdentifier: SUPPLIER_PRODUCT_COST_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'cost',
      type: FieldType.CURRENCY,
      label: 'Cost',
      description: 'What the supplier charges us for one unit',
      icon: 'IconCoins',
      isNullable: true,
    },
    {
      universalIdentifier: SUPPLIER_PRODUCT_COST_VALID_FROM_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'costValidFrom',
      type: FieldType.DATE,
      label: 'Cost valid from',
      description: 'The date from which this cost holds',
      icon: 'IconCalendar',
      isNullable: true,
    },
    {
      universalIdentifier: SUPPLIER_PRODUCT_AVAILABILITY_QTY_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'availabilityQty',
      type: FieldType.NUMBER,
      label: 'Available quantity',
      description: 'Units the supplier says it has; empty = unknown',
      icon: 'IconPackages',
      isNullable: true,
    },
    {
      universalIdentifier: SUPPLIER_PRODUCT_IN_STOCK_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'inStock',
      type: FieldType.SELECT,
      label: 'In stock',
      description: 'In or out of stock, for suppliers that give no quantity',
      icon: 'IconCheckbox',
      isNullable: false,
      defaultValue: "'UNKNOWN'",
      options: [
        { value: 'YES', label: 'Yes', position: 0, color: 'green' },
        { value: 'NO', label: 'No', position: 1, color: 'red' },
        { value: 'UNKNOWN', label: 'Unknown', position: 2, color: 'gray' },
      ],
    },
    {
      universalIdentifier: SUPPLIER_PRODUCT_LEAD_TIME_DAYS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'leadTimeDays',
      type: FieldType.NUMBER,
      label: 'Lead time (days)',
      description: 'Whole days from order to dispatch by the supplier',
      icon: 'IconClock',
      isNullable: true,
    },
    {
      // Written by the PIM sync only: the row is live here but rejected in PIM Atlas,
      // which never revives a product on its own, so Ecom restores it there by hand.
      universalIdentifier: SUPPLIER_PRODUCT_ATLAS_NEEDS_REVIEW_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'atlasNeedsReview',
      type: FieldType.BOOLEAN,
      label: 'Needs Atlas review',
      description: 'Set by the PIM sync: live here but rejected in PIM Atlas; Ecom restores it in Atlas',
      icon: 'IconAlertTriangle',
      isNullable: false,
      defaultValue: false,
    },
    {
      universalIdentifier: SUPPLIER_PRODUCT_PRODUCT_KEY_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'productKey',
      type: FieldType.TEXT,
      label: 'Product key',
      description:
        "The text `<the supplier's pimSupplierIdx>:<supplierCode>`; the one unique field, by which a CSV import finds an existing row",
      icon: 'IconKey',
      isNullable: true,
      isUnique: true,
    },
    {
      universalIdentifier: SUPPLIER_PRODUCT_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'notes',
      type: FieldType.TEXT,
      label: 'Notes',
      description: 'Free text on this product',
      icon: 'IconNote',
      isNullable: true,
    },
    {
      universalIdentifier: SUPPLIER_PRODUCT_ARCHIVED_AT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'archivedAt',
      type: FieldType.DATE_TIME,
      label: 'Archived at',
      description: 'When this row went out of use; empty while in use',
      icon: 'IconArchive',
      isNullable: true,
      defaultValue: null,
    },
    {
      // Twenty's number field has no minimum, so "1 or more" is kept by the writers
      // (twenty-ingest, the connectors), not by the field. Ingest and the volkanos connector
      // bind to this exact name. Ecom and Admin edit it; Member does not.
      universalIdentifier: SUPPLIER_PRODUCT_PRIORITY_RANK_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'priorityRank',
      type: FieldType.NUMBER,
      label: 'Priority (1 = first)',
      description:
        'Which offer of one SKU is tried first: a whole number, 1 or more, 1 = first. Empty = not ranked.',
      icon: 'IconListNumbers',
      universalSettings: { dataType: 'int' },
      isNullable: true,
      defaultValue: null,
    },
    {
      // Written by twenty-ingest only; read-only for every role a person holds.
      universalIdentifier: SUPPLIER_PRODUCT_RANK_ISSUE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'rankIssue',
      type: FieldType.SELECT,
      label: 'Rank problem',
      description: 'Written by twenty-ingest only; read-only for people. Empty = no problem found.',
      icon: 'IconAlertTriangle',
      isNullable: true,
      defaultValue: null,
      options: [
        { value: 'DUPLICATE', label: 'Duplicate rank', position: 0, color: 'red' },
        { value: 'MISSING', label: 'Missing rank', position: 1, color: 'orange' },
      ],
    },
    {
      // Resupply (PURE resupply ask, 2026-12-17): whether the supplier restocks this product.
      // Kept by Ecom and confirmed monthly; none of the resupply fields feed PIM stock.
      universalIdentifier: SUPPLIER_PRODUCT_RESUPPLY_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'resupply',
      type: FieldType.SELECT,
      label: 'Resupply',
      description:
        'Whether the supplier restocks this product: unlimited, limited or none. Empty = unknown. Kept by Ecom. Does not feed PIM stock.',
      icon: 'IconRefresh',
      isNullable: true,
      defaultValue: null,
      options: [
        { value: 'UNLIMITED', label: 'Unlimited', position: 0, color: 'green' },
        { value: 'LIMITED', label: 'Limited', position: 1, color: 'orange' },
        { value: 'NONE', label: 'None', position: 2, color: 'red' },
      ],
    },
    {
      // Written by the "Confirm resupply" command; twenty-ingest reads it to decide resupplyDue.
      universalIdentifier: SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_AT_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'resupplyConfirmedAt',
      type: FieldType.DATE_TIME,
      label: 'Resupply confirmed at',
      description:
        'When Ecom last confirmed the resupply value with the supplier (set by the Confirm resupply command). Empty = never confirmed. Does not feed PIM stock.',
      icon: 'IconCalendarCheck',
      isNullable: true,
      defaultValue: null,
    },
    {
      // Set nightly by twenty-ingest, cleared by the "Confirm resupply" command.
      universalIdentifier: SUPPLIER_PRODUCT_RESUPPLY_DUE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'resupplyDue',
      type: FieldType.BOOLEAN,
      label: 'Resupply due',
      description:
        'Set nightly by twenty-ingest when resupply is set and its confirmation is missing or older than one calendar month; cleared by the Confirm resupply command. Does not feed PIM stock.',
      icon: 'IconBellRinging',
      isNullable: false,
      defaultValue: false,
    },
  ],
});
