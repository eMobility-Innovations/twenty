import { defineRole, SystemPermissionFlag } from 'twenty-sdk/define';

import { MANAGER_ROLE_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

// Karol 2 Dec 2026 — Manager = the Executives capabilities of Rob's layer
// (status, triage, agreements editable); permanent delete (destroy) stays with Admin.
export default defineRole({
  universalIdentifier: MANAGER_ROLE_UNIVERSAL_IDENTIFIER,
  label: 'Manager',
  description:
    'For managers: edits the suppliers including the status, the triage result and the agreements; never removes a record for good',
  canUpdateAllSettings: false,
  canAccessAllAgentChatChannels: false,
  canBeAssignedToAgents: false,
  canBeAssignedToUsers: true,
  canBeAssignedToApiKeys: true,
  permissionFlagUniversalIdentifiers: [
    SystemPermissionFlag.UPLOAD_FILE,
    SystemPermissionFlag.DOWNLOAD_FILE,
  ],
  recordsPermissions: {
    canReadAllRecords: true,
    canCreateAllRecords: true,
    canUpdateAllRecords: true,
    canSoftDeleteAllRecords: true,
    canDestroyAllRecords: false,
  },
});
