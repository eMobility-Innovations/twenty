import {
  FieldType,
  getFieldUniversalIdentifier,
  RelationType,
  ViewFilterOperand,
} from 'twenty-sdk/define';

import { SUPPLIER_OBJECT_UNIVERSAL_IDENTIFIER } from 'src/constants/core-identifiers';
import {
  APPLICATION_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_ARCHIVED_AT_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_AVAILABILITY_QTY_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_AVAILABILITY_UNLIMITED_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_COST_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_SHIPS_TO_CUSTOMER_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_COST_VALID_FROM_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_IN_STOCK_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_LEAD_TIME_DAYS_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_PRODUCT_KEY_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_SUPPLIER_CODE_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_SUPPLIER_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCTS_RECORDS_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCTS_VIEW_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';
import productsRecordsOnSupplier from 'src/fields/products-records-on-supplier.field';
import supplierOnSupplierProduct from 'src/fields/supplier-on-supplier-product.field';
import supplierProductsMenuItem from 'src/navigation-menu-items/supplier-products.navigation-menu-item';
import supplierProduct from 'src/objects/supplier-product.object';
import archivedSupplierProducts from 'src/views/archived-supplier-products.view';
import productsWithoutACost from 'src/views/products-without-a-cost.view';
import productsWithoutAKey from 'src/views/products-without-a-key.view';
import supplierProductsView from 'src/views/supplier-products.view';
import rankProblems from 'src/views/rank-problems.view';
import supplierProductsRanked from 'src/views/supplier-products-ranked.view';
import { ViewSortDirection } from 'twenty-sdk/define';
import {
  SUPPLIER_PRODUCT_RANK_ISSUE_FIELD_UNIVERSAL_IDENTIFIER as RANK_ISSUE_ID,
  SUPPLIER_PRODUCT_PRIORITY_RANK_FIELD_UNIVERSAL_IDENTIFIER as PRIORITY_RANK_ID,
  SUPPLIER_PRODUCT_ARCHIVED_AT_FIELD_UNIVERSAL_IDENTIFIER as ARCHIVED_AT_ID,
  SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER as SKU_ID,
} from 'src/constants/universal-identifiers';
import { describe, expect, it } from 'vitest';

// Only what these tests read. defineObject returns a wide config; the tests pin a slice of it.
type Field = {
  name: string;
  type: string;
  isNullable?: boolean;
  defaultValue?: unknown;
  options?: readonly { value: string }[];
  isSearchable?: boolean;
  isUnique?: boolean;
};
const fields = (object: { config: { fields?: readonly unknown[] } }) =>
  (object.config.fields ?? []) as Field[];
const fieldNames = (object: { config: { fields?: readonly unknown[] } }) =>
  fields(object).map((entry) => entry.name);
const objectField = (object: { config: { fields?: readonly unknown[] } }, name: string) =>
  fields(object).find((entry) => entry.name === name);

const fieldTypeCases: [string, FieldType][] = [
  ['supplierCode', FieldType.TEXT],
  ['sku', FieldType.TEXT],
  ['cost', FieldType.CURRENCY],
  ['costValidFrom', FieldType.DATE],
  ['availabilityQty', FieldType.NUMBER],
  ['availabilityUnlimited', FieldType.BOOLEAN],
  ['shipsToCustomer', FieldType.SELECT],
  ['inStock', FieldType.SELECT],
  ['leadTimeDays', FieldType.NUMBER],
  ['atlasNeedsReview', FieldType.BOOLEAN],
  ['productKey', FieldType.TEXT],
  ['notes', FieldType.TEXT],
  ['archivedAt', FieldType.DATE_TIME],
  ['priorityRank', FieldType.NUMBER],
  ['rankIssue', FieldType.SELECT],
  ['resupply', FieldType.SELECT],
  ['resupplyConfirmedAt', FieldType.DATE_TIME],
  ['resupplyDue', FieldType.BOOLEAN],
];

describe('products module object', () => {
  it('should define supplierProduct without errors or warnings', () => {
    expect(supplierProduct.errors).toEqual([]);
    expect(supplierProduct.warnings).toEqual([]);
    expect(supplierProduct.config.nameSingular).toBe('supplierProduct');
    expect(supplierProduct.config.namePlural).toBe('supplierProducts');
    expect(supplierProduct.config.labelSingular).toBe('Supplier product');
    expect(supplierProduct.config.labelPlural).toBe('Supplier products');
  });

  it('should define exactly these fields, in order', () => {
    expect(fieldNames(supplierProduct)).toEqual([
      'supplierCode',
      'sku',
      'cost',
      'costValidFrom',
      'availabilityQty',
      'availabilityUnlimited',
      'shipsToCustomer',
      'inStock',
      'leadTimeDays',
      'atlasNeedsReview',
      'productKey',
      'notes',
      'archivedAt',
      'priorityRank',
      'rankIssue',
      'resupply',
      'resupplyConfirmedAt',
      'resupplyDue',
    ]);
  });

  it('should keep the direct shipping override optional', () => {
    expect(objectField(supplierProduct, 'shipsToCustomer')).toMatchObject({
      isNullable: true,
      defaultValue: null,
      description: expect.stringContaining('Leave blank to use the supplier'),
      options: [{ value: 'YES', label: 'Yes' }, { value: 'NO', label: 'No' }].map(
        (option) => expect.objectContaining(option),
      ),
    });
  });

  it('should default unlimited availability to false and explain its precedence', () => {
    expect(objectField(supplierProduct, 'availabilityUnlimited')).toMatchObject({
      type: FieldType.BOOLEAN,
      isNullable: false,
      defaultValue: false,
      description: expect.stringContaining('availabilityQty is ignored'),
    });
  });

  it('should default the Atlas review flag to false and never leave it empty', () => {
    const flag = objectField(supplierProduct, 'atlasNeedsReview');
    expect(flag?.defaultValue).toBe(false);
    expect(flag?.isNullable).toBe(false);
  });

  it.each(fieldTypeCases)('should type %s as %s', (name, type) => {
    expect(objectField(supplierProduct, name)?.type).toBe(type);
  });

  it('should require a stock status and default it to unknown', () => {
    const inStock = objectField(supplierProduct, 'inStock');
    expect(inStock?.options?.map((option) => option.value)).toEqual(['YES', 'NO', 'UNKNOWN']);
    expect(inStock?.defaultValue).toBe("'UNKNOWN'");
    expect(inStock?.isNullable).toBe(false);
  });

  it('should allow unknown availability quantity and lead time', () => {
    expect(objectField(supplierProduct, 'availabilityQty')?.isNullable).toBe(true);
    expect(objectField(supplierProduct, 'leadTimeDays')?.isNullable).toBe(true);
  });

  it('should make supplierCode and sku searchable', () => {
    expect(objectField(supplierProduct, 'supplierCode')?.isSearchable).toBe(true);
    expect(objectField(supplierProduct, 'sku')?.isSearchable).toBe(true);
  });

  it('should make productKey nullable and the one unique field', () => {
    expect(objectField(supplierProduct, 'productKey')?.isNullable).toBe(true);
    expect(fields(supplierProduct).filter((entry) => entry.isUnique).map((entry) => entry.name)).toEqual(
      ['productKey'],
    );
  });

  it('should carry no source field: a row is found by productKey, not a source marker', () => {
    expect(fieldNames(supplierProduct).includes('source')).toBe(false);
  });

  it('should leave archivedAt empty until a product goes out of use', () => {
    expect(objectField(supplierProduct, 'archivedAt')?.isNullable).toBe(true);
  });
});

// defineField returns a union over every field type; only a relation field has these properties.
type Relation = {
  config: {
    universalSettings?: { relationType?: unknown } | null;
    relationTargetObjectMetadataUniversalIdentifier?: string;
    relationTargetFieldMetadataUniversalIdentifier?: string;
  };
};
const relation = (field: unknown) => field as Relation;

describe('products module relations', () => {
  it('should hang products on the core supplier, each side naming the other', () => {
    expect(supplierOnSupplierProduct.errors).toEqual([]);
    expect(productsRecordsOnSupplier.errors).toEqual([]);
    expect(supplierOnSupplierProduct.config.name).toBe('supplier');
    expect(supplierOnSupplierProduct.config.objectUniversalIdentifier).toBe(
      SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
    );
    expect(relation(supplierOnSupplierProduct).config.universalSettings?.relationType).toBe(
      RelationType.MANY_TO_ONE,
    );
    expect(
      relation(supplierOnSupplierProduct).config.relationTargetObjectMetadataUniversalIdentifier,
    ).toBe(SUPPLIER_OBJECT_UNIVERSAL_IDENTIFIER);
    expect(
      relation(supplierOnSupplierProduct).config.relationTargetFieldMetadataUniversalIdentifier,
    ).toBe(SUPPLIER_PRODUCTS_RECORDS_FIELD_UNIVERSAL_IDENTIFIER);
    expect(productsRecordsOnSupplier.config.name).toBe('productsRecords');
    expect(productsRecordsOnSupplier.config.objectUniversalIdentifier).toBe(
      SUPPLIER_OBJECT_UNIVERSAL_IDENTIFIER,
    );
    expect(relation(productsRecordsOnSupplier).config.universalSettings?.relationType).toBe(
      RelationType.ONE_TO_MANY,
    );
    expect(
      relation(productsRecordsOnSupplier).config.relationTargetObjectMetadataUniversalIdentifier,
    ).toBe(SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER);
    expect(
      relation(productsRecordsOnSupplier).config.relationTargetFieldMetadataUniversalIdentifier,
    ).toBe(SUPPLIER_PRODUCT_SUPPLIER_FIELD_UNIVERSAL_IDENTIFIER);
  });
});

// Only what these tests read. The SDK types both lists as optional and the operand as a wider union.
type ViewDefinition = {
  config: {
    fields?: readonly { fieldMetadataUniversalIdentifier: string }[];
    filters?: readonly {
      fieldMetadataUniversalIdentifier: string;
      operand?: unknown;
      subFieldName?: string;
    }[];
  };
};
const columns = (view: ViewDefinition) =>
  (view.config.fields ?? []).map((entry) => entry.fieldMetadataUniversalIdentifier);
const filters = (view: ViewDefinition) =>
  (view.config.filters ?? []).map((entry) => [entry.fieldMetadataUniversalIdentifier, entry.operand]);
const viewFilter = (view: ViewDefinition, id: string) =>
  (view.config.filters ?? []).find((entry) => entry.fieldMetadataUniversalIdentifier === id);

const productNameFieldMetadataUniversalIdentifier = getFieldUniversalIdentifier({
  applicationUniversalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  name: 'name',
});

describe('products views on the supplierProduct object', () => {
  it('should define the four views without errors on the supplierProduct object', () => {
    for (const view of [
      supplierProductsView,
      productsWithoutACost,
      productsWithoutAKey,
      archivedSupplierProducts,
    ]) {
      expect(view.errors).toEqual([]);
      expect(view.config.objectUniversalIdentifier).toBe(SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER);
    }
  });

  it('should show the in-use products', () => {
    expect(supplierProductsView.config.name).toBe('Supplier products');
    expect(columns(supplierProductsView)).toEqual([
      productNameFieldMetadataUniversalIdentifier,
      SUPPLIER_PRODUCT_SUPPLIER_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_SUPPLIER_CODE_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_COST_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_COST_VALID_FROM_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_AVAILABILITY_QTY_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_IN_STOCK_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_LEAD_TIME_DAYS_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_AVAILABILITY_UNLIMITED_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_SHIPS_TO_CUSTOMER_FIELD_UNIVERSAL_IDENTIFIER,
    ]);
    expect(filters(supplierProductsView)).toEqual([
      [SUPPLIER_PRODUCT_ARCHIVED_AT_FIELD_UNIVERSAL_IDENTIFIER, ViewFilterOperand.IS_EMPTY],
    ]);
  });

  it('should show the in-use products without a cost', () => {
    expect(productsWithoutACost.config.name).toBe('Products without a cost');
    expect(columns(productsWithoutACost)).toEqual([
      productNameFieldMetadataUniversalIdentifier,
      SUPPLIER_PRODUCT_SUPPLIER_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_SUPPLIER_CODE_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_COST_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_COST_VALID_FROM_FIELD_UNIVERSAL_IDENTIFIER,
    ]);
    expect(filters(productsWithoutACost)).toEqual([
      [SUPPLIER_PRODUCT_COST_FIELD_UNIVERSAL_IDENTIFIER, ViewFilterOperand.IS_EMPTY],
      [SUPPLIER_PRODUCT_ARCHIVED_AT_FIELD_UNIVERSAL_IDENTIFIER, ViewFilterOperand.IS_EMPTY],
    ]);
    expect(
      viewFilter(productsWithoutACost, SUPPLIER_PRODUCT_COST_FIELD_UNIVERSAL_IDENTIFIER)?.subFieldName,
    ).toBe('amountMicros');
  });

  it('should show the in-use products without a key', () => {
    expect(productsWithoutAKey.config.name).toBe('Products without a key');
    expect(columns(productsWithoutAKey)).toEqual([
      productNameFieldMetadataUniversalIdentifier,
      SUPPLIER_PRODUCT_SUPPLIER_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_SUPPLIER_CODE_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_COST_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_COST_VALID_FROM_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_PRODUCT_KEY_FIELD_UNIVERSAL_IDENTIFIER,
    ]);
    expect(filters(productsWithoutAKey)).toEqual([
      [SUPPLIER_PRODUCT_PRODUCT_KEY_FIELD_UNIVERSAL_IDENTIFIER, ViewFilterOperand.IS_EMPTY],
      [SUPPLIER_PRODUCT_ARCHIVED_AT_FIELD_UNIVERSAL_IDENTIFIER, ViewFilterOperand.IS_EMPTY],
    ]);
  });

  it('should show the out-of-use products', () => {
    expect(archivedSupplierProducts.config.name).toBe('Archived supplier products');
    expect(columns(archivedSupplierProducts)).toEqual([
      productNameFieldMetadataUniversalIdentifier,
      SUPPLIER_PRODUCT_SUPPLIER_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_SUPPLIER_CODE_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_ARCHIVED_AT_FIELD_UNIVERSAL_IDENTIFIER,
    ]);
    expect(filters(archivedSupplierProducts)).toEqual([
      [SUPPLIER_PRODUCT_ARCHIVED_AT_FIELD_UNIVERSAL_IDENTIFIER, ViewFilterOperand.IS_NOT_EMPTY],
    ]);
  });
});

// defineNavigationMenuItem returns a config these tests read through one loose shape.
type NavigationMenuItem = {
  errors: readonly unknown[];
  config: {
    name: string;
    viewUniversalIdentifier: string;
  };
};
const readMenuItem = (item: unknown) => item as NavigationMenuItem;

describe('products navigation', () => {
  it('should open the Supplier products view', () => {
    const item = readMenuItem(supplierProductsMenuItem);
    expect(item.errors).toEqual([]);
    expect(item.config.name).toBe('supplierProducts');
    expect(item.config.viewUniversalIdentifier).toBe(SUPPLIER_PRODUCTS_VIEW_UNIVERSAL_IDENTIFIER);
  });
});

describe('supplier product ranking (RM #30800)', () => {
  it('should keep priorityRank an optional whole number under its fixed name and label', () => {
    expect(objectField(supplierProduct, 'priorityRank')).toMatchObject({
      type: FieldType.NUMBER,
      label: 'Priority (1 = first)',
      isNullable: true,
      defaultValue: null,
      universalSettings: { dataType: 'int' },
    });
  });

  it('should keep rankIssue an optional select of exactly DUPLICATE and MISSING', () => {
    const field = objectField(supplierProduct, 'rankIssue');
    expect(field).toMatchObject({ type: FieldType.SELECT, label: 'Rank problem', isNullable: true, defaultValue: null });
    expect((field?.options ?? []).map((option) => option.value)).toEqual(['DUPLICATE', 'MISSING']);
  });

  it('should list the in-use offers sorted by sku and then priorityRank, both ascending', () => {
    expect(supplierProductsRanked.errors).toEqual([]);
    expect(supplierProductsRanked.config.name).toBe('Supplier products by SKU (ranked)');
    expect((supplierProductsRanked.config.sorts ?? []).map((sort) => [sort.fieldMetadataUniversalIdentifier, sort.direction])).toEqual([
      [SKU_ID, ViewSortDirection.ASC],
      [PRIORITY_RANK_ID, ViewSortDirection.ASC],
    ]);
    expect((supplierProductsRanked.config.filters ?? []).map((filter) => [filter.fieldMetadataUniversalIdentifier, filter.operand])).toEqual([
      [ARCHIVED_AT_ID, ViewFilterOperand.IS_EMPTY],
    ]);
    expect((supplierProductsRanked.config.fields ?? []).map((field) => field.fieldMetadataUniversalIdentifier)).toEqual(
      expect.arrayContaining([SKU_ID, PRIORITY_RANK_ID]),
    );
  });

  it('should show the rank problems: rankIssue is not empty', () => {
    expect(rankProblems.errors).toEqual([]);
    expect(rankProblems.config.name).toBe('Rank problems');
    expect((rankProblems.config.filters ?? []).map((filter) => [filter.fieldMetadataUniversalIdentifier, filter.operand])).toEqual([
      [RANK_ISSUE_ID, ViewFilterOperand.IS_NOT_EMPTY],
    ]);
    expect((rankProblems.config.fields ?? []).map((field) => field.fieldMetadataUniversalIdentifier)).toEqual(
      expect.arrayContaining([RANK_ISSUE_ID, PRIORITY_RANK_ID, SKU_ID]),
    );
  });
});
