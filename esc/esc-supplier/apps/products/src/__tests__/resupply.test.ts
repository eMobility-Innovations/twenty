import {
  FieldType,
  getFieldUniversalIdentifier,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  ViewFilterOperand,
} from 'twenty-sdk/define';
import { describe, expect, it, vi } from 'vitest';

import confirmResupplyCommand from 'src/command-menu-items/confirm-resupply.command-menu-item';
import {
  APPLICATION_UNIVERSAL_IDENTIFIER,
  CONFIRM_RESUPPLY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_ARCHIVED_AT_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_AT_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_BY_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RESUPPLY_DUE_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RESUPPLY_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_SUPPLIER_CODE_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_SUPPLIER_FIELD_UNIVERSAL_IDENTIFIER,
  WORKSPACE_MEMBER_PRODUCTS_RESUPPLY_CONFIRMATIONS_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';
import productsResupplyConfirmations from 'src/fields/products-resupply-confirmations-on-workspace-member.field';
import resupplyConfirmedBy from 'src/fields/resupply-confirmed-by-on-supplier-product.field';
import supplierProduct from 'src/objects/supplier-product.object';
import {
  buildResupplyConfirmation,
  chunk,
  describeResupplyConfirmation,
} from 'src/utils/resupply-confirmation';
import resupplyClaimsDue from 'src/views/resupply-claims-due.view';

// The typed availability helpers throw at runtime: `twenty app build` rewrites the expression
// into a string from the source text. Here they are replaced by a stand-in that records the call.
vi.mock('twenty-sdk/define', async (importOriginal) => ({
  ...(await importOriginal<typeof import('twenty-sdk/define')>()),
  objectPermissions: 'objectPermissions',
  everyEquals: (...args: unknown[]) => `everyEquals(${args.map(String).join(', ')})`,
}));

// Only what these tests read. defineObject returns a wide config; the tests pin a slice of it.
type Field = {
  universalIdentifier: string;
  name: string;
  type: string;
  label: string;
  description?: string;
  isNullable?: boolean;
  defaultValue?: unknown;
  options?: readonly { value: string; color: string }[];
};
const objectField = (name: string) =>
  ((supplierProduct.config.fields ?? []) as Field[]).find((entry) => entry.name === name);

describe('resupply fields on supplierProduct', () => {
  it('should keep resupply an optional select of UNLIMITED, LIMITED and NONE', () => {
    const field = objectField('resupply');
    expect(field).toMatchObject({
      universalIdentifier: SUPPLIER_PRODUCT_RESUPPLY_FIELD_UNIVERSAL_IDENTIFIER,
      type: FieldType.SELECT,
      label: 'Resupply',
      isNullable: true,
      defaultValue: null,
    });
    expect((field?.options ?? []).map((option) => [option.value, option.color])).toEqual([
      ['UNLIMITED', 'green'],
      ['LIMITED', 'orange'],
      ['NONE', 'red'],
    ]);
  });

  it('should keep resupplyConfirmedAt an optional date-time', () => {
    expect(objectField('resupplyConfirmedAt')).toMatchObject({
      universalIdentifier: SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_AT_FIELD_UNIVERSAL_IDENTIFIER,
      type: FieldType.DATE_TIME,
      label: 'Resupply confirmed at',
      isNullable: true,
    });
  });

  it('should keep resupplyDue a boolean defaulting to false', () => {
    expect(objectField('resupplyDue')).toMatchObject({
      universalIdentifier: SUPPLIER_PRODUCT_RESUPPLY_DUE_FIELD_UNIVERSAL_IDENTIFIER,
      type: FieldType.BOOLEAN,
      label: 'Resupply due',
      isNullable: false,
      defaultValue: false,
    });
  });

  it('should say on every resupply field that it does not feed PIM stock', () => {
    for (const name of ['resupply', 'resupplyConfirmedAt', 'resupplyDue']) {
      expect(objectField(name)?.description).toContain('Does not feed PIM stock');
    }
    expect(resupplyConfirmedBy.config.description).toContain('Does not feed PIM stock');
  });

  it('should relate resupplyConfirmedBy to the standard workspaceMember, each side naming the other', () => {
    const workspaceMember = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier;
    expect(resupplyConfirmedBy.errors).toEqual([]);
    expect(productsResupplyConfirmations.errors).toEqual([]);
    expect(resupplyConfirmedBy.config).toMatchObject({
      universalIdentifier: SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_BY_FIELD_UNIVERSAL_IDENTIFIER,
      objectUniversalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
      type: FieldType.RELATION,
      name: 'resupplyConfirmedBy',
      label: 'Resupply confirmed by',
      relationTargetObjectMetadataUniversalIdentifier: workspaceMember,
      relationTargetFieldMetadataUniversalIdentifier:
        WORKSPACE_MEMBER_PRODUCTS_RESUPPLY_CONFIRMATIONS_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: 'SET_NULL',
        joinColumnName: 'resupplyConfirmedById',
      },
    });
    expect(productsResupplyConfirmations.config).toMatchObject({
      objectUniversalIdentifier: workspaceMember,
      type: FieldType.RELATION,
      name: 'productsResupplyConfirmations',
      relationTargetObjectMetadataUniversalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier:
        SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_BY_FIELD_UNIVERSAL_IDENTIFIER,
      universalSettings: { relationType: RelationType.ONE_TO_MANY },
    });
  });
});

describe('Resupply claims due view', () => {
  it('should list in-use products whose resupply is due, with the confirmation columns', () => {
    expect(resupplyClaimsDue.errors).toEqual([]);
    expect(resupplyClaimsDue.config.name).toBe('Resupply claims due');
    expect(resupplyClaimsDue.config.objectUniversalIdentifier).toBe(
      SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
    );
    expect(
      (resupplyClaimsDue.config.filters ?? []).map((filter) => [
        filter.fieldMetadataUniversalIdentifier,
        filter.operand,
        filter.value,
      ]),
    ).toEqual([
      [SUPPLIER_PRODUCT_RESUPPLY_DUE_FIELD_UNIVERSAL_IDENTIFIER, ViewFilterOperand.IS, 'true'],
      [SUPPLIER_PRODUCT_ARCHIVED_AT_FIELD_UNIVERSAL_IDENTIFIER, ViewFilterOperand.IS_EMPTY, ''],
    ]);
    expect(
      (resupplyClaimsDue.config.fields ?? []).map((field) => field.fieldMetadataUniversalIdentifier),
    ).toEqual([
      getFieldUniversalIdentifier({
        applicationUniversalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
        objectUniversalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
        name: 'name',
      }),
      SUPPLIER_PRODUCT_SUPPLIER_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_SUPPLIER_CODE_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_RESUPPLY_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_AT_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_BY_FIELD_UNIVERSAL_IDENTIFIER,
    ]);
  });
});

describe('Confirm resupply command', () => {
  it('should run the confirm-resupply front component on a supplier product selection', () => {
    expect(confirmResupplyCommand.errors).toEqual([]);
    expect(confirmResupplyCommand.warnings).toEqual([]);
    expect(confirmResupplyCommand.config).toMatchObject({
      label: 'Confirm resupply',
      availabilityType: 'RECORD_SELECTION',
      availabilityObjectUniversalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
      frontComponentUniversalIdentifier: CONFIRM_RESUPPLY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
    });
  });

  it('should be offered only to a role that may update supplier products', () => {
    expect(confirmResupplyCommand.config.conditionalAvailabilityExpression).toBe(
      'everyEquals(objectPermissions, canUpdateObjectRecords, true)',
    );
  });
});

describe('buildResupplyConfirmation', () => {
  const now = new Date('2026-12-17T10:30:00.000Z');

  it('should stamp now, the member and clear resupplyDue', () => {
    const plan = buildResupplyConfirmation({
      records: [{ id: 'a', resupply: 'UNLIMITED' }],
      workspaceMemberId: 'member-1',
      now,
    });
    expect(plan.data).toEqual({
      resupplyConfirmedAt: '2026-12-17T10:30:00.000Z',
      resupplyConfirmedById: 'member-1',
      resupplyDue: false,
    });
    expect(plan.confirmIds).toEqual(['a']);
    expect(plan.skippedIds).toEqual([]);
  });

  it('should skip rows whose resupply is empty and confirm the rest', () => {
    const plan = buildResupplyConfirmation({
      records: [
        { id: 'a', resupply: 'LIMITED' },
        { id: 'b', resupply: null },
        { id: 'c', resupply: 'NONE' },
        { id: 'd', resupply: '' },
      ],
      workspaceMemberId: 'member-1',
      now,
    });
    expect(plan.confirmIds).toEqual(['a', 'c']);
    expect(plan.skippedIds).toEqual(['b', 'd']);
  });

  it('should refuse without a workspace member', () => {
    expect(() =>
      buildResupplyConfirmation({ records: [], workspaceMemberId: '', now }),
    ).toThrow();
  });
});

describe('describeResupplyConfirmation', () => {
  it('should count the confirmed products', () => {
    expect(describeResupplyConfirmation({ confirmedCount: 3, skippedCount: 0 })).toBe(
      'Resupply confirmed for 3 products',
    );
    expect(describeResupplyConfirmation({ confirmedCount: 1, skippedCount: 0 })).toBe(
      'Resupply confirmed for 1 product',
    );
  });

  it('should report the skipped products', () => {
    expect(describeResupplyConfirmation({ confirmedCount: 2, skippedCount: 1 })).toBe(
      'Resupply confirmed for 2 products; skipped 1 product with no resupply value',
    );
  });
});

describe('chunk', () => {
  it('should split ids into bounded batches, keeping every id once', () => {
    expect(chunk(['a', 'b', 'c', 'd', 'e'], 2)).toEqual([['a', 'b'], ['c', 'd'], ['e']]);
    expect(chunk([], 2)).toEqual([]);
  });
});
