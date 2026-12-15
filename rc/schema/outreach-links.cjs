// RC CRM (rc.crm.fiszu.com): the outreach workflow's fields on Opportunity, and the Lead
// Generator's own limited API key. Idempotent. Runs inside twenty-rc-server-1 with the one-hour
// admin key from temp-admin-key.cjs; README.md has the steps.
//   node apply.js        add the fields
//   node apply.js key    also create the role and key. The token is written to /tmp/leadgen-key only.
const fs = require('fs');
const { token } = JSON.parse(fs.readFileSync('/tmp/rc-key.json'));
const NAME = 'remote-crew-leadgen';
const FIELDS = [
  { name: 'chatwootConversationId', label: 'Chatwoot conversation', type: 'TEXT', icon: 'IconMessage' },
  { name: 'chatwootCode', label: 'Chatwoot code', type: 'TEXT', icon: 'IconHash' },
  { name: 'websiteLink', label: 'Website', type: 'LINKS', icon: 'IconWorld' },
];

async function gql(query, variables) {
  const r = await fetch('http://localhost:3000/metadata', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 600));
  return j.data;
}

async function addFields(opportunity) {
  const have = opportunity.fieldsList.map((f) => f.name);
  for (const f of FIELDS) {
    if (have.includes(f.name)) { console.log(f.name, 'already exists'); continue; }
    await gql('mutation($i:CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }',
      { i: { field: { ...f, objectMetadataId: opportunity.id, isNullable: true } } });
    console.log(f.name, 'created');
  }
}

async function ensureRole(byName) {
  const { getRoles } = await gql('{ getRoles { id label } }');
  const id = getRoles.find((r) => r.label === NAME)?.id
    ?? (await gql('mutation($i:CreateRoleInput!){ createOneRole(createRoleInput:$i){ id } }', { i: {
      label: NAME,
      description: 'Lead Generator: reads opportunities and contacts, saves the website link',
      canUpdateAllSettings: false, canAccessAllTools: false,
      canReadAllObjectRecords: false, canUpdateAllObjectRecords: false,
      canSoftDeleteAllObjectRecords: false, canDestroyAllObjectRecords: false,
      canBeAssignedToUsers: false, canBeAssignedToAgents: false, canBeAssignedToApiKeys: true,
    } })).createOneRole.id;
  const allow = (object, update) => ({
    objectMetadataId: byName[object].id, canReadObjectRecords: true, canUpdateObjectRecords: update,
    canSoftDeleteObjectRecords: false, canDestroyObjectRecords: false,
  });
  await gql(`mutation($i:UpsertObjectPermissionsInput!){
    upsertObjectPermissions(upsertObjectPermissionsInput:$i){ objectMetadataId } }`,
  { i: { roleId: id, objectPermissions: [allow('opportunity', true), allow('person', false), allow('company', false)] } });
  return id;
}

async function addKey(byName) {
  const roleId = await ensureRole(byName);
  const { apiKeys } = await gql('{ apiKeys { name revokedAt } }');
  if (apiKeys.some((k) => k.name === NAME && !k.revokedAt)) { console.log('key already exists'); return; }
  const expiresAt = new Date(Date.now() + 365 * 86400e3).toISOString();
  const { createApiKey } = await gql('mutation($i:CreateApiKeyInput!){ createApiKey(input:$i){ id } }',
    { i: { name: NAME, expiresAt, roleId } });
  const made = await gql(`mutation($id:UUID!,$e:String!){
    generateApiKeyToken(apiKeyId:$id, expiresAt:$e){ token } }`, { id: createApiKey.id, e: expiresAt });
  fs.writeFileSync('/tmp/leadgen-key', made.generateApiKeyToken.token, { mode: 0o600 });
  console.log('key', createApiKey.id, 'created, expires', expiresAt);
}

(async () => {
  const { objects } = await gql(`{ objects(paging:{first:200}) {
    edges { node { id nameSingular fieldsList { name } } } } }`);
  const byName = Object.fromEntries(objects.edges.map((e) => [e.node.nameSingular, e.node]));
  await addFields(byName.opportunity);
  if (process.argv[2] === 'key') await addKey(byName);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
