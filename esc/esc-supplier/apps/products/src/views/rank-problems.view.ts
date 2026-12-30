// Offers whose rank twenty-ingest found wrong (duplicate or missing), for Ecom to fix (RM #30800)
import { defineView, getFieldUniversalIdentifier, ViewFilterOperand } from 'twenty-sdk/define';

import {
  APPLICATION_UNIVERSAL_IDENTIFIER,
  RANK_PROBLEMS_NAME_VIEW_FIELD_UNIVERSAL_IDENTIFIER,
  RANK_PROBLEMS_PRIORITY_RANK_VIEW_FIELD_UNIVERSAL_IDENTIFIER,
  RANK_PROBLEMS_RANK_ISSUE_FILTER_UNIVERSAL_IDENTIFIER,
  RANK_PROBLEMS_RANK_ISSUE_VIEW_FIELD_UNIVERSAL_IDENTIFIER,
  RANK_PROBLEMS_SKU_VIEW_FIELD_UNIVERSAL_IDENTIFIER,
  RANK_PROBLEMS_SUPPLIER_VIEW_FIELD_UNIVERSAL_IDENTIFIER,
  RANK_PROBLEMS_VIEW_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_PRIORITY_RANK_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RANK_ISSUE_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_SUPPLIER_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default defineView({
  universalIdentifier: RANK_PROBLEMS_VIEW_UNIVERSAL_IDENTIFIER,
  name: 'Rank problems',
  objectUniversalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  fields: [
    {
      universalIdentifier: RANK_PROBLEMS_NAME_VIEW_FIELD_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: getFieldUniversalIdentifier({
        applicationUniversalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
        objectUniversalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
        name: 'name',
      }),
      position: 0,
      isVisible: true,
    },
    {
      universalIdentifier: RANK_PROBLEMS_SUPPLIER_VIEW_FIELD_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SUPPLIER_PRODUCT_SUPPLIER_FIELD_UNIVERSAL_IDENTIFIER,
      position: 1,
      isVisible: true,
    },
    {
      universalIdentifier: RANK_PROBLEMS_SKU_VIEW_FIELD_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SUPPLIER_PRODUCT_SKU_FIELD_UNIVERSAL_IDENTIFIER,
      position: 2,
      isVisible: true,
    },
    {
      universalIdentifier: RANK_PROBLEMS_PRIORITY_RANK_VIEW_FIELD_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SUPPLIER_PRODUCT_PRIORITY_RANK_FIELD_UNIVERSAL_IDENTIFIER,
      position: 3,
      isVisible: true,
    },
    {
      universalIdentifier: RANK_PROBLEMS_RANK_ISSUE_VIEW_FIELD_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SUPPLIER_PRODUCT_RANK_ISSUE_FIELD_UNIVERSAL_IDENTIFIER,
      position: 4,
      isVisible: true,
    },
  ],
  filters: [
    {
      universalIdentifier: RANK_PROBLEMS_RANK_ISSUE_FILTER_UNIVERSAL_IDENTIFIER,
      fieldMetadataUniversalIdentifier: SUPPLIER_PRODUCT_RANK_ISSUE_FIELD_UNIVERSAL_IDENTIFIER,
      operand: ViewFilterOperand.IS_NOT_EMPTY,
      value: '',
    },
  ],
});
