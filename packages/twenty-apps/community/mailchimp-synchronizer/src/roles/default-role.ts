import { STANDARD_OBJECT, defineApplicationRole } from 'twenty-sdk/define';

export default defineApplicationRole({
  universalIdentifier: 'f0d18dd3-eb73-41dc-8e5d-6332cede1d54',
  label: 'Mailchimp synchronizer function role',
  description:
    'Reads people, whose changes start the function, and their companies',
  canReadAllObjectRecords: false,
  canUpdateAllObjectRecords: false,
  canSoftDeleteAllObjectRecords: false,
  canDestroyAllObjectRecords: false,
  canUpdateAllSettings: false,
  objectPermissions: [
    {
      objectUniversalIdentifier: STANDARD_OBJECT.person.universalIdentifier,
      canReadObjectRecords: true,
    },
    {
      objectUniversalIdentifier: STANDARD_OBJECT.company.universalIdentifier,
      canReadObjectRecords: true,
    },
  ],
});
