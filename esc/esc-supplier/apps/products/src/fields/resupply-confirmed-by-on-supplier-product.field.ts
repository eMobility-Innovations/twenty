import {
  defineField,
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_BY_FIELD_UNIVERSAL_IDENTIFIER,
  WORKSPACE_MEMBER_PRODUCTS_RESUPPLY_CONFIRMATIONS_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// Who last confirmed resupply: the workspace member who ran "Confirm resupply".
// SET_NULL: removing a member never removes the products they confirmed.
export default defineField({
  universalIdentifier: SUPPLIER_PRODUCT_RESUPPLY_CONFIRMED_BY_FIELD_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  type: FieldType.RELATION,
  name: 'resupplyConfirmedBy',
  label: 'Resupply confirmed by',
  description:
    'The workspace member who last confirmed the resupply value (set by the Confirm resupply command). Does not feed PIM stock.',
  icon: 'IconUserCheck',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
  relationTargetFieldMetadataUniversalIdentifier:
    WORKSPACE_MEMBER_PRODUCTS_RESUPPLY_CONFIRMATIONS_FIELD_UNIVERSAL_IDENTIFIER,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'resupplyConfirmedById',
  },
});
