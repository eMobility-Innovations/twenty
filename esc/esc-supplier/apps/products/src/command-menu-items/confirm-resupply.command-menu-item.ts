import { defineCommandMenuItem, everyEquals, objectPermissions } from 'twenty-sdk/define';

import {
  CONFIRM_RESUPPLY_COMMAND_MENU_ITEM_UNIVERSAL_IDENTIFIER,
  CONFIRM_RESUPPLY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// Ecom selects the rows it has confirmed with the supplier (one or many) and runs this.
// Shown only to a role that may update supplier products.
export default defineCommandMenuItem({
  universalIdentifier: CONFIRM_RESUPPLY_COMMAND_MENU_ITEM_UNIVERSAL_IDENTIFIER,
  label: 'Confirm resupply',
  shortLabel: 'Confirm resupply',
  isPinned: true,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: CONFIRM_RESUPPLY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  conditionalAvailabilityExpression: everyEquals(
    objectPermissions,
    'canUpdateObjectRecords',
    true,
  ),
});
