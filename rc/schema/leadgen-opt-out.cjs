// RC CRM: lets the Lead Generator's role set a person's `outreachStatus`, and no other field on Person,
// so an unsubscribe on a website becomes Do not contact. Idempotent; run it again after adding a Person
// field, because a new field is editable for the role until it is locked here. Runs inside
// twenty-rc-server-1 with the one-hour admin key; README.md has the steps. `node <script> undo` takes it back.
const fs = require('fs');
const { token } = JSON.parse(fs.readFileSync('/tmp/rc-key.json'));
const ROLE = 'remote-crew-leadgen';
// The CRM writes the last two by itself on every update.
const EDITABLE = new Set(['outreachStatus', 'updatedAt', 'updatedBy']);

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

const allowPersonUpdate = (roleId, objectMetadataId, update) => gql(
  `mutation($i:UpsertObjectPermissionsInput!){
    upsertObjectPermissions(upsertObjectPermissionsInput:$i){ objectMetadataId } }`,
  { i: { roleId, objectPermissions: [{
    objectMetadataId, canReadObjectRecords: true, canUpdateObjectRecords: update,
    canSoftDeleteObjectRecords: false, canDestroyObjectRecords: false }] } });

(async () => {
  const { objects } = await gql(`{ objects(paging:{first:200}) {
    edges { node { id nameSingular fieldsList { id name } } } } }`);
  const person = objects.edges.map((e) => e.node).find((n) => n.nameSingular === 'person');
  const role = (await gql('{ getRoles { id label } }')).getRoles.find((r) => r.label === ROLE);
  if (!role || !person.fieldsList.some((f) => f.name === 'outreachStatus')) throw new Error('role or outreachStatus is missing');
  if (process.argv[2] === 'undo') {
    await allowPersonUpdate(role.id, person.id, false);
    console.log('people are read-only for', ROLE);
    return;
  }
  const locked = person.fieldsList.filter((f) => !EDITABLE.has(f.name));
  // The locks come first: the role is never able to edit more than it should.
  await gql(`mutation($i:UpsertFieldPermissionsInput!){
    upsertFieldPermissions(upsertFieldPermissionsInput:$i){ id } }`,
  { i: { roleId: role.id, fieldPermissions: locked.map((f) => ({
    objectMetadataId: person.id, fieldMetadataId: f.id, canUpdateFieldValue: false })) } });
  console.log('locked', locked.length, 'of', person.fieldsList.length, 'person fields');
  await allowPersonUpdate(role.id, person.id, true);
  console.log(ROLE, 'may set outreachStatus');
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
