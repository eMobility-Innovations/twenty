import { describe, expect, it } from 'vitest';

import {
  comparePermissions,
  MEMBER_ROLE_DESIRED,
} from '../../scripts/member-role-desired.mjs';

describe('Member desired permissions', () => {
  it('should make exactly the two agreement objects, the six lifecycle fields, the campaign status, the priority rank and the rank problem read-only', () => {
    expect(MEMBER_ROLE_DESIRED.objectPermissions).toEqual([
      '7e8b8128-0a38-42c6-a524-6c5c81d52812',
      '5d6497c3-5c66-42ae-bbd7-147a3a21143d',
    ].map((objectMetadataId) => ({
      objectMetadataId,
      canReadObjectRecords: true,
      canUpdateObjectRecords: false,
      canSoftDeleteObjectRecords: false,
      canDestroyObjectRecords: false,
    })));
    expect(MEMBER_ROLE_DESIRED.fieldPermissions).toEqual([
      '0d697575-5396-43b8-8742-8c364a5f6210',
      '410407ad-a4ad-42c8-b22d-0071838776b7',
      '6e4e1fb3-1fbb-4b7c-a8fc-201f81b6eef1',
      'ca06063b-dd76-4fde-9d19-748668849ebe',
      'fdb0a2b3-b533-44a4-8cc2-fb56a85ac365',
      '8b2d03a4-9458-48e6-8230-6046d4daa5d4',
    ].map((fieldMetadataId) => ({
      objectMetadataId: '0991bf48-fee6-443c-8c40-b4cb069891d6',
      fieldMetadataId,
      canReadFieldValue: true,
      canUpdateFieldValue: false,
    })).concat([{
      objectMetadataId: 'cab580fd-6eb1-46f2-a5a6-4bb3a47855c4',
      fieldMetadataId: '1148e927-24cc-4931-bf59-739f69646db9',
      canReadFieldValue: true,
      canUpdateFieldValue: false,
    }]).concat([
      'b843328e-efa4-4f6a-9a6c-4ca79d170da9',
      'e30285df-43be-4674-94bc-f897bc0330a9',
    ].map((fieldMetadataId) => ({
      objectMetadataId: '04a259f1-9896-4dad-9374-95547ed735a2',
      fieldMetadataId,
      canReadFieldValue: true,
      canUpdateFieldValue: false,
    }))));
  });

  it('should report no differences for matching permissions', () => {
    expect(comparePermissions(MEMBER_ROLE_DESIRED, structuredClone(MEMBER_ROLE_DESIRED))).toEqual([]);
  });

  it('should report one difference for an editable lifecycle field', () => {
    const current = structuredClone(MEMBER_ROLE_DESIRED);
    current.fieldPermissions[0].canUpdateFieldValue = true;

    expect(comparePermissions(MEMBER_ROLE_DESIRED, current)).toEqual([{
      kind: 'fieldPermissions',
      expected: MEMBER_ROLE_DESIRED.fieldPermissions[0],
      actual: current.fieldPermissions[0],
      mismatches: ['canUpdateFieldValue'],
    }]);
  });

  it('should report one difference for a missing object permission', () => {
    const current = structuredClone(MEMBER_ROLE_DESIRED);
    current.objectPermissions.shift();

    expect(comparePermissions(MEMBER_ROLE_DESIRED, current)).toEqual([{
      kind: 'objectPermissions',
      expected: MEMBER_ROLE_DESIRED.objectPermissions[0],
      actual: undefined,
      mismatches: [],
    }]);
  });
});
