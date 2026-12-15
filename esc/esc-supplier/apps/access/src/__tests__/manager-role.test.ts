/// <reference types="vite/client" />

import {
  SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
  SUPPLIER_PRODUCT_RANK_ISSUE_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/module-identifiers';
import { MANAGER_ROLE_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import ecomRoleDefinition from 'src/roles/ecom.role';
import managerRoleDefinition from 'src/roles/manager.role';
import { SystemPermissionFlag } from 'twenty-sdk/define';
import { describe, expect, it } from 'vitest';

// As in the Ecom tests, read the SDK's role union through a loose config shape.
type RoleDefinition = {
  config: {
    universalIdentifier: string;
    label: string;
    canBeAssignedToUsers: boolean;
    canBeAssignedToApiKeys: boolean;
    canBeAssignedToAgents: boolean;
    canAccessAllAgentChatChannels: boolean;
    canUpdateAllSettings: boolean;
    permissionFlagUniversalIdentifiers?: string[];
    recordsPermissions: Record<string, unknown>;
  };
};
const read = (role: unknown) => role as RoleDefinition;
const { config } = read(managerRoleDefinition);

describe('manager role', () => {
  it('should be the Manager role, assignable to users and API keys but not agents', () => {
    expect(config.label).toBe('Manager');
    expect(config.universalIdentifier).toBe(MANAGER_ROLE_UNIVERSAL_IDENTIFIER);
    expect(config.canBeAssignedToUsers).toBe(true);
    expect(config.canBeAssignedToApiKeys).toBe(true);
    expect(config.canBeAssignedToAgents).toBe(false);
    expect(config.canAccessAllAgentChatChannels).toBe(false);
    expect(config.canUpdateAllSettings).toBe(false);
  });

  it('should grant exactly the upload and download file permission flags', () => {
    expect((config.permissionFlagUniversalIdentifiers ?? []).slice().sort()).toEqual(
      [SystemPermissionFlag.UPLOAD_FILE, SystemPermissionFlag.DOWNLOAD_FILE].sort(),
    );
  });

  it('should grant read, create, update and soft delete without destroy, and lock only the rank problem', () => {
    const { objects, ...roleWide } = config.recordsPermissions;
    expect(roleWide).toStrictEqual({
      canReadAllRecords: true,
      canCreateAllRecords: true,
      canUpdateAllRecords: true,
      canSoftDeleteAllRecords: true,
      canDestroyAllRecords: false,
    });
    expect(config).not.toHaveProperty('uneditableFields');
    // The one override (RM #30800): twenty-ingest writes the rank problem, no person does.
    expect(objects).toStrictEqual([
      {
        objectUniversalIdentifier: SUPPLIER_PRODUCT_OBJECT_UNIVERSAL_IDENTIFIER,
        canReadAllRecords: true,
        canCreateAllRecords: true,
        canUpdateAllRecords: true,
        canSoftDeleteAllRecords: true,
        canDestroyAllRecords: false,
        uneditableFields: [SUPPLIER_PRODUCT_RANK_ISSUE_FIELD_UNIVERSAL_IDENTIFIER],
      },
    ]);
  });

  it('should have a different identifier from Ecom and no duplicate role labels', () => {
    expect(config.universalIdentifier).not.toBe(read(ecomRoleDefinition).config.universalIdentifier);

    const roles = import.meta.glob('../roles/**/*.role.ts', { eager: true, import: 'default' });
    const labels = Object.values(roles).map((role) => read(role).config.label);
    expect(labels).toContain('Manager');
    expect(labels).toContain('Ecom');
    expect(new Set(labels).size).toBe(labels.length);
  });
});
