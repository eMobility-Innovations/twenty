type ObjectPermission = {
  objectMetadataId: string;
  canReadObjectRecords: boolean | null;
  canUpdateObjectRecords: boolean | null;
  canSoftDeleteObjectRecords: boolean | null;
  canDestroyObjectRecords: boolean | null;
};

type FieldPermission = {
  objectMetadataId: string;
  fieldMetadataId: string;
  canReadFieldValue: boolean | null;
  canUpdateFieldValue: boolean | null;
};

type Permissions = {
  objectPermissions: ObjectPermission[];
  fieldPermissions: FieldPermission[];
};

export const MEMBER_ROLE_DESIRED: Permissions;

export function comparePermissions(desired: Permissions, current: Permissions): {
  kind: keyof Permissions;
  expected: ObjectPermission | FieldPermission;
  actual: ObjectPermission | FieldPermission | undefined;
  mismatches: string[];
}[];
