import { comparePermissions, MEMBER_ROLE_DESIRED } from './member-role-desired.mjs';

const GET_ROLES = `query {
  getRoles {
    id label canReadAllObjectRecords
    objectPermissions {
      objectMetadataId canReadObjectRecords canUpdateObjectRecords
      canSoftDeleteObjectRecords canDestroyObjectRecords
    }
    fieldPermissions { objectMetadataId fieldMetadataId canReadFieldValue canUpdateFieldValue }
  }
}`;
const GET_METADATA = `query {
  objects(paging:{first:200}) {
    edges { node { id universalIdentifier fields(paging:{first:200}) {
      edges { node { id universalIdentifier } }
    } } }
  }
}`;
const UPSERT_OBJECTS = `mutation($i: UpsertObjectPermissionsInput!) {
  upsertObjectPermissions(upsertObjectPermissionsInput: $i) { objectMetadataId }
}`;
const UPSERT_FIELDS = `mutation($i: UpsertFieldPermissionsInput!) {
  upsertFieldPermissions(upsertFieldPermissionsInput: $i) { fieldMetadataId }
}`;

class ApiError extends Error {}

async function graphql(query, variables) {
  const url = process.env.TWENTY_API_URL.replace(/\/+$/, '');
  const response = await fetch(`${url}/metadata`, {
    method: 'POST',
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.TWENTY_API_KEY}`,
    },
    body: JSON.stringify({ query, variables }),
  });
  const result = await response.json();
  if (result.errors?.length) {
    throw new ApiError(result.errors.map(({ message }) => message).join('\n'));
  }
  if (!response.ok || !result.data) {
    throw new ApiError(`Metadata request failed (HTTP ${response.status})`);
  }
  return result.data;
}

async function getMember() {
  const { getRoles } = await graphql(GET_ROLES);
  const roles = getRoles.filter(({ label }) => label === 'Member');
  if (roles.length !== 1) {
    throw new Error(`Expected exactly one role with label Member, found ${roles.length}`);
  }
  const [role] = roles;
  if (!role.id || !Array.isArray(role.objectPermissions) || !Array.isArray(role.fieldPermissions)) {
    throw new Error('Member response is missing its role ID or permission lists');
  }
  return role;
}

function resolveNode(edges, identifier) {
  const matches = edges.filter(({ node }) => node.universalIdentifier === identifier);
  if (matches.length !== 1 || !matches[0].node.id) {
    throw new Error(`Expected exactly one metadata node with universalIdentifier ${identifier}`);
  }
  return matches[0].node;
}

function resolveDesired(objects) {
  return {
    objectPermissions: MEMBER_ROLE_DESIRED.objectPermissions.map((permission) => ({
      ...permission,
      objectMetadataId: resolveNode(objects, permission.objectMetadataId).id,
    })),
    fieldPermissions: MEMBER_ROLE_DESIRED.fieldPermissions.map((permission) => {
      const object = resolveNode(objects, permission.objectMetadataId);
      return {
        ...permission,
        objectMetadataId: object.id,
        fieldMetadataId: resolveNode(object.fields.edges, permission.fieldMetadataId).id,
      };
    }),
  };
}

function canReadObject(role, objectMetadataId) {
  const permission = role.objectPermissions.find((row) => row.objectMetadataId === objectMetadataId);
  return permission?.canReadObjectRecords ?? role.canReadAllObjectRecords;
}

function findDifferences(desired, role) {
  return comparePermissions(desired, {
    objectPermissions: role.objectPermissions,
    fieldPermissions: role.fieldPermissions.map((permission) => ({
      ...permission,
      canReadFieldValue:
        canReadObject(role, permission.objectMetadataId) === true &&
        permission.canReadFieldValue !== false,
    })),
  });
}

async function apply(role, differences) {
  const objects = differences.filter(({ kind }) => kind === 'objectPermissions');
  const fields = differences.filter(({ kind }) => kind === 'fieldPermissions');

  for (const { expected } of fields) {
    if (canReadObject(role, expected.objectMetadataId) !== true) {
      throw new Error(`Member needs object read access on ${expected.objectMetadataId} for field read access`);
    }
  }

  if (objects.length > 0) {
    // Twenty replaces the entire role's object permissions with the supplied list.
    const allObjects = new Map(role.objectPermissions.map((row) => [row.objectMetadataId, row]));
    for (const { expected } of objects) {
      allObjects.set(expected.objectMetadataId, expected);
    }
    await graphql(UPSERT_OBJECTS, { i: { roleId: role.id, objectPermissions: [...allObjects.values()] } });
  }
  if (fields.length > 0) {
    // Twenty only stores field restrictions. Null keeps the object's read grant.
    const fieldPermissions = fields.map(({ expected }) => ({ ...expected, canReadFieldValue: null }));
    await graphql(UPSERT_FIELDS, { i: { roleId: role.id, fieldPermissions } });
  }
}

function report(differences) {
  for (const { expected, actual, mismatches } of differences) {
    const id = expected.fieldMetadataId ?? expected.objectMetadataId;
    const message = actual
      ? mismatches.map((key) => `${key} is ${actual[key]}, expected ${expected[key]}`).join(', ')
      : 'missing permission';
    console.log(`Member ${id}: ${message}`);
  }
  if (differences.length === 0) {
    console.log('Member permissions match');
  }
  return differences.length === 0 ? 0 : 1;
}

async function main(args) {
  const [mode = '--check'] = args;
  if (args.length > 1 || !['--check', '--apply'].includes(mode)) {
    throw new Error('Usage: node scripts/member-role.mjs [--check | --apply]');
  }
  if (!process.env.TWENTY_API_URL || !process.env.TWENTY_API_KEY) {
    throw new Error('Set TWENTY_API_URL and TWENTY_API_KEY');
  }

  const role = await getMember();
  const { objects } = await graphql(GET_METADATA);
  const desired = resolveDesired(objects.edges);
  const differences = findDifferences(desired, role);
  if (mode === '--apply' && differences.length > 0) {
    await apply(role, differences);
    return report(findDifferences(desired, await getMember()));
  }
  return report(differences);
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  const key = process.env.TWENTY_API_KEY;
  const message = key ? error.message.replaceAll(key, '[redacted]') : error.message;
  console.error(message);
  process.exitCode = error instanceof ApiError ? 3 : 2;
}
