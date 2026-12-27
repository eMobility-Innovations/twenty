import { defineApplicationRole } from 'twenty-sdk/define';

export default defineApplicationRole({
  universalIdentifier: '18e4640c-f3ea-46c5-a6cf-380e44b25048',
  label: 'Fireflies function role',
  description:
    'No rights of its own: the function calls Twenty with the API key from the settings',
  canReadAllObjectRecords: false,
  canUpdateAllObjectRecords: false,
  canSoftDeleteAllObjectRecords: false,
  canDestroyAllObjectRecords: false,
  canUpdateAllSettings: false,
});
