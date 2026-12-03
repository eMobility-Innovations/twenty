import { FieldType } from 'twenty-sdk/define';
import { SUPPLIER_OBJECT_UNIVERSAL_IDENTIFIER } from 'src/constants/core-identifiers';
import * as universalIdentifiers from 'src/constants/universal-identifiers';
import formsRecipientsOnSupplier from 'src/fields/forms-recipients-on-supplier.field';
import supplierOnRecipient from 'src/fields/supplier-on-supplier-form-recipient.field';
import answer from 'src/objects/supplier-form-answer.object';
import campaign, { SupplierFormCampaignStatus } from 'src/objects/supplier-form-campaign.object';
import recipient, {
  SupplierFormLanguage,
  SupplierFormRecipientStatus,
} from 'src/objects/supplier-form-recipient.object';
import form, { SupplierFormStatus } from 'src/objects/supplier-form.object';
import { describe, expect, it } from 'vitest';

type Field = {
  name: string;
  type?: string;
  isNullable?: boolean;
  options?: { value: string; label: string; position: number; color: string }[] | null;
};
const findField = (object: { config: { fields?: readonly unknown[] } }, name: string) =>
  ((object.config.fields ?? []) as Field[]).find((f) => f.name === name) ?? null;
const optionValues = (object: { config: { fields?: readonly unknown[] } }, name: string) =>
  findField(object, name)?.options?.map((o) => o.value) ?? [];

describe('forms module objects', () => {
  it.each([
    ['supplierForm', 'supplierForms', form],
    ['supplierFormCampaign', 'supplierFormCampaigns', campaign],
    ['supplierFormRecipient', 'supplierFormRecipients', recipient],
    ['supplierFormAnswer', 'supplierFormAnswers', answer],
  ])('should define %s without errors', (singular, plural, object) => {
    expect(object.errors).toEqual([]);
    expect(object.warnings).toEqual([]);
    expect(object.config.nameSingular).toBe(singular);
    expect(object.config.namePlural).toBe(plural);
  });

  it('should offer the statuses the logic reads', () => {
    expect(optionValues(form, 'status')).toEqual(Object.values(SupplierFormStatus));
    expect(optionValues(campaign, 'status')).toEqual(Object.values(SupplierFormCampaignStatus));
    expect(optionValues(recipient, 'status')).toEqual(Object.values(SupplierFormRecipientStatus));
    expect(optionValues(recipient, 'language')).toEqual(Object.values(SupplierFormLanguage));
  });

  it('should offer the campaign lifecycle Draft, Ready, Open, Closed in that order', () => {
    const status = findField(campaign, 'status');
    expect(status?.options).toEqual([
      { value: 'DRAFT', label: 'Draft', position: 0, color: 'gray' },
      { value: 'READY', label: 'Ready to open', position: 1, color: 'blue' },
      { value: 'OPEN', label: 'Open', position: 2, color: 'green' },
      { value: 'CLOSED', label: 'Closed', position: 3, color: 'orange' },
    ]);
  });

  it('should give the campaign the answer-date window and the open-problem field', () => {
    const answerDateFrom = findField(campaign, 'answerDateFrom');
    expect(answerDateFrom?.type).toBe(FieldType.DATE);
    expect(answerDateFrom?.isNullable).toBe(true);

    const answerDateTo = findField(campaign, 'answerDateTo');
    expect(answerDateTo?.type).toBe(FieldType.DATE);
    expect(answerDateTo?.isNullable).toBe(true);

    const openProblem = findField(campaign, 'openProblem');
    expect(openProblem?.type).toBe(FieldType.TEXT);
    expect(openProblem?.isNullable).toBe(true);
  });

  it('should keep every universal identifier unique', () => {
    const uuids = Object.values(universalIdentifiers as Record<string, unknown>).filter(
      (value): value is string =>
        typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
    );
    expect(new Set(uuids).size).toBe(uuids.length);
  });

  it('should hang recipients on the core supplier from inside this module', () => {
    expect(supplierOnRecipient.errors).toEqual([]);
    expect(formsRecipientsOnSupplier.errors).toEqual([]);
    expect(formsRecipientsOnSupplier.config.objectUniversalIdentifier).toBe(
      SUPPLIER_OBJECT_UNIVERSAL_IDENTIFIER,
    );
    expect(formsRecipientsOnSupplier.config.name).toBe('formsRecipients');
  });
});
