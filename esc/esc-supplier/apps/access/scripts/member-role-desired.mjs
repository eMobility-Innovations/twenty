import {
  SUPPLIER_AGREEMENT_COMMITMENT_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_AGREEMENT_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_FORM_CAMPAIGN_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_FORM_CAMPAIGN_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_LIFECYCLE_NEGOTIATION_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_LIFECYCLE_PENDING_DECISION_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_LIFECYCLE_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_LIFECYCLE_TRIAGE_DATE_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_LIFECYCLE_TRIAGE_FIT_SIGNAL_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_LIFECYCLE_TRIAGE_SCORE_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_PRIORITY_RANK_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RANK_ISSUE_FIELD_UNIVERSAL_IDENTIFIER,
} from '../src/constants/module-identifiers.ts';

export const MEMBER_ROLE_DESIRED = {
  objectPermissions: [
    SUPPLIER_AGREEMENT_OBJECT_UNIVERSAL_IDENTIFIER,
    SUPPLIER_AGREEMENT_COMMITMENT_OBJECT_UNIVERSAL_IDENTIFIER,
  ].map((objectMetadataId) => ({
    objectMetadataId,
    canReadObjectRecords: true,
    canUpdateObjectRecords: false,
    canSoftDeleteObjectRecords: false,
    canDestroyObjectRecords: false,
  })),
  fieldPermissions: [
    ...[
      SUPPLIER_LIFECYCLE_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_LIFECYCLE_TRIAGE_SCORE_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_LIFECYCLE_TRIAGE_FIT_SIGNAL_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_LIFECYCLE_TRIAGE_DATE_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_LIFECYCLE_NEGOTIATION_NOTES_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_LIFECYCLE_PENDING_DECISION_FIELD_UNIVERSAL_IDENTIFIER,
    ].map((fieldMetadataId) => ({
      objectMetadataId: SUPPLIER_OBJECT_UNIVERSAL_IDENTIFIER,
      fieldMetadataId,
      canReadFieldValue: true,
      canUpdateFieldValue: false,
    })),
    {
      // A Manager sets a forms campaign to Ready; twenty-ingest opens it (Karol, 2026-12-03).
      objectMetadataId: SUPPLIER_FORM_CAMPAIGN_OBJECT_UNIVERSAL_IDENTIFIER,
      fieldMetadataId: SUPPLIER_FORM_CAMPAIGN_STATUS_FIELD_UNIVERSAL_IDENTIFIER,
      canReadFieldValue: true,
      canUpdateFieldValue: false,
    },
    // Ecom ranks the offers of a SKU; Member only reads the rank and the rank problem (RM #30800).
    ...[
      SUPPLIER_PRODUCT_PRIORITY_RANK_FIELD_UNIVERSAL_IDENTIFIER,
      SUPPLIER_PRODUCT_RANK_ISSUE_FIELD_UNIVERSAL_IDENTIFIER,
    ].map((fieldMetadataId) => ({
      objectMetadataId: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
      fieldMetadataId,
      canReadFieldValue: true,
      canUpdateFieldValue: false,
    })),
  ],
};

export function comparePermissions(desired, current) {
  return ['objectPermissions', 'fieldPermissions'].flatMap((kind) =>
    desired[kind].flatMap((expected) => {
      const actual = current[kind].find((permission) =>
        permission.objectMetadataId === expected.objectMetadataId &&
        permission.fieldMetadataId === expected.fieldMetadataId,
      );
      const mismatches = actual
        ? Object.keys(expected).filter((key) => actual[key] !== expected[key])
        : [];
      return actual && mismatches.length === 0
        ? []
        : [{ kind, expected, actual, mismatches }];
    }),
  );
}
