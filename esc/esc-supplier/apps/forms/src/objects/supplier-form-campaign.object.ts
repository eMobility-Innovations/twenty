import { defineObject, FieldType } from 'twenty-sdk/define';

import {
  SUPPLIER_FORM_CAMPAIGN_ANSWER_DATE_FROM_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_FORM_CAMPAIGN_ANSWER_DATE_TO_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_FORM_CAMPAIGN_DEADLINE_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_FORM_CAMPAIGN_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_FORM_CAMPAIGN_OPEN_PROBLEM_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_FORM_CAMPAIGN_PARAMETERS_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_FORM_CAMPAIGN_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// A Manager sets READY; twenty-ingest checks it within a minute and sets OPEN (links issued)
// or back to DRAFT with the reason in Open problem. Links answer only while the campaign is OPEN.
export enum SupplierFormCampaignStatus {
  DRAFT = 'DRAFT',
  READY = 'READY',
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
}

// One send of one form version. The built-in `name` is the campaign's title.
export default defineObject({
  universalIdentifier: SUPPLIER_FORM_CAMPAIGN_OBJECT_UNIVERSAL_IDENTIFIER,
  nameSingular: 'supplierFormCampaign',
  namePlural: 'supplierFormCampaigns',
  labelSingular: 'Form campaign',
  labelPlural: 'Form campaigns',
  description: 'One send of one form version to a list of recipients',
  icon: 'IconSend',
  fields: [
    {
      universalIdentifier: SUPPLIER_FORM_CAMPAIGN_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'status',
      type: FieldType.SELECT,
      label: 'Status',
      icon: 'IconProgressCheck',
      isNullable: false,
      defaultValue: `'${SupplierFormCampaignStatus.DRAFT}'`,
      options: [
        { value: SupplierFormCampaignStatus.DRAFT, label: 'Draft', position: 0, color: 'gray' },
        { value: SupplierFormCampaignStatus.READY, label: 'Ready to open', position: 1, color: 'blue' },
        { value: SupplierFormCampaignStatus.OPEN, label: 'Open', position: 2, color: 'green' },
        { value: SupplierFormCampaignStatus.CLOSED, label: 'Closed', position: 3, color: 'orange' },
      ],
    },
    {
      universalIdentifier: SUPPLIER_FORM_CAMPAIGN_DEADLINE_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'deadline',
      type: FieldType.DATE_TIME,
      label: 'Deadline',
      description:
        'Personal links stop working at this moment; at least 24 hours ahead when set to Ready',
      icon: 'IconCalendarDue',
      isNullable: true,
      defaultValue: null,
    },
    {
      universalIdentifier: SUPPLIER_FORM_CAMPAIGN_PARAMETERS_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'parameters',
      type: FieldType.RAW_JSON,
      label: 'Parameters',
      description: 'Values this send gives the form, for example the allowed date range and the deadline wording per language',
      icon: 'IconAdjustments',
    },
    {
      universalIdentifier: SUPPLIER_FORM_CAMPAIGN_ANSWER_DATE_FROM_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'answerDateFrom',
      type: FieldType.DATE,
      label: 'Answer dates from',
      description: 'Earliest date a supplier may enter in date answers (optional)',
      icon: 'IconCalendarStart',
      isNullable: true,
      defaultValue: null,
    },
    {
      universalIdentifier: SUPPLIER_FORM_CAMPAIGN_ANSWER_DATE_TO_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'answerDateTo',
      type: FieldType.DATE,
      label: 'Answer dates to',
      description: 'Latest date a supplier may enter in date answers (optional)',
      icon: 'IconCalendarEnd',
      isNullable: true,
      defaultValue: null,
    },
    {
      universalIdentifier: SUPPLIER_FORM_CAMPAIGN_OPEN_PROBLEM_FIELD_UNIVERSAL_IDENTIFIER,
      name: 'openProblem',
      type: FieldType.TEXT,
      label: 'Open problem',
      description: 'Why the campaign went back to Draft instead of opening; empty when it opened',
      icon: 'IconAlertTriangle',
      isNullable: true,
      defaultValue: null,
    },
  ],
});
