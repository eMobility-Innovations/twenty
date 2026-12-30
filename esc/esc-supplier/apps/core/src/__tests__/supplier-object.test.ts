import { FieldType } from 'twenty-sdk/define';
import supplier, { SupplierLanguage, SupplierType } from 'src/objects/supplier.object';
import { describe, expect, it } from 'vitest';

const field = (name: string) => supplier.config.fields?.find((f) => f.name === name);
const optionValues = (name: string) =>
  ((field(name) as { options?: { value: string }[] })?.options ?? []).map((o) => o.value);

describe('supplier object', () => {
  it('should pass the SDK validation', () => {
    expect(supplier.errors).toEqual([]);
    expect(supplier.warnings).toEqual([]);
  });

  it('should keep the names every module relates to', () => {
    expect(supplier.config.nameSingular).toBe('supplier');
    expect(supplier.config.namePlural).toBe('suppliers');
  });

  it('should offer supplier, forwarder and courier as types', () => {
    expect(optionValues('supplierType')).toEqual(Object.values(SupplierType));
    expect(field('supplierType')?.defaultValue).toBe("'SUPPLIER'");
  });

  it('should offer English and Chinese as languages', () => {
    expect(optionValues('language')).toEqual(Object.values(SupplierLanguage));
  });

  it('should allow a blank region or a supported dispatch region', () => {
    expect(field('region')).toMatchObject({
      type: FieldType.SELECT,
      isNullable: true,
      defaultValue: null,
    });
    expect(optionValues('region')).toEqual(['UK', 'EU', 'CN', 'US']);
  });

  it('should allow direct shipping to be yes, no, or unset', () => {
    expect(field('shipsToCustomer')).toMatchObject({
      type: FieldType.SELECT,
      isNullable: true,
      defaultValue: null,
    });
    expect(optionValues('shipsToCustomer')).toEqual(['YES', 'NO']);
  });

  it('should keep the Credit Tracker id optional', () => {
    expect(field('creditTrackerId')?.isNullable).toBe(true);
  });

  it('should keep both archive fields optional', () => {
    expect(field('archivedAt')).toMatchObject({ isNullable: true, defaultValue: null });
    expect(field('archivedReason')).toMatchObject({ isNullable: true });
  });

  it('should keep the PIM supplier idx optional and searchable', () => {
    expect(field('pimSupplierIdx')).toMatchObject({
      type: FieldType.TEXT,
      isNullable: true,
      isSearchable: true,
      label: 'PIM supplier idx',
      isUnique: true,
    });
  });

  it('should keep the delivery SLA an optional whole number of days under its fixed name', () => {
    expect(field('deliverySlaDays')).toMatchObject({
      type: FieldType.NUMBER,
      isNullable: true,
      defaultValue: null,
      universalSettings: { dataType: 'int' },
      label: 'Delivery SLA (days)',
      description: 'Default days from order to dispatch; used only when an offer has no lead time.',
    });
  });

  it('should keep the PIM supplier idx the only unique supplier field', () => {
    const uniqueFieldNames = (supplier.config.fields ?? [])
      .filter((f) => f.isUnique)
      .map((f) => f.name);
    expect(uniqueFieldNames).toEqual(['pimSupplierIdx']);
  });
});
