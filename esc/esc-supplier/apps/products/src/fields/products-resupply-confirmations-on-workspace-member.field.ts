import {
  defineField,
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_BY_FIELD_UNIVERSAL_IDENTIFIER,
  WORKSPACE_MEMBER_PRODUCTS_RESUPPLY_CONFIRMATIONS_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// The reverse side on Twenty's standard workspaceMember object. It belongs to this module and
// leaves with it.
export default defineField({
  universalIdentifier: WORKSPACE_MEMBER_PRODUCTS_RESUPPLY_CONFIRMATIONS_FIELD_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'productsResupplyConfirmations',
  label: 'Resupply confirmations',
  description: 'Supplier products whose resupply this member last confirmed (products module)',
  icon: 'IconPackage',
  relationTargetObjectMetadataUniversalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  relationTargetFieldMetadataUniversalIdentifier:
    SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_BY_FIELD_UNIVERSAL_IDENTIFIER,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
});
