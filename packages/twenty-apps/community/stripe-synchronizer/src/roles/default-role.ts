import { defineApplicationRole } from 'twenty-sdk/define';

export default defineApplicationRole({
  universalIdentifier: '165c88c7-cd5c-48b9-b0c6-e014e0f4ec9b',
  label: 'Stripe synchronizer function role',
  description:
    'No rights of its own: the function calls Twenty with the API key from the settings',
  canReadAllObjectRecords: false,
  canUpdateAllObjectRecords: false,
  canSoftDeleteAllObjectRecords: false,
  canDestroyAllObjectRecords: false,
  canUpdateAllSettings: false,
});
