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

// The CRM REPLACES the role's whole list with the one it is given: an object left out loses its rights. So this
// always sends all three, as outreach-links.cjs does. Sending person alone on 2026-12-21 took away opportunities
// and companies, and no website was built until it was put back.
const saveRights = (roleId, idOf, personUpdate) => gql(
  `mutation($i:UpsertObjectPermissionsInput!){
    upsertObjectPermissions(upsertObjectPermissionsInput:$i){ objectMetadataId } }`,
  { i: { roleId, objectPermissions: [['opportunity', true], ['company', false], ['person', personUpdate]]
    .map(([name, update]) => ({
      objectMetadataId: idOf(name), canReadObjectRecords: true, canUpdateObjectRecords: update,
      canSoftDeleteObjectRecords: false, canDestroyObjectRecords: false })) } });

(async () => {
  const { objects } = await gql(`{ objects(paging:{first:200}) {
    edges { node { id nameSingular fieldsList { id name } } } } }`);
  const byName = Object.fromEntries(objects.edges.map((e) => [e.node.nameSingular, e.node]));
  const missing = ['opportunity', 'company', 'person'].filter((n) => !byName[n]);
  if (missing.length) throw new Error('missing object: ' + missing.join(', '));
  const idOf = (name) => byName[name].id;
  const { person } = byName;
  const role = (await gql('{ getRoles { id label } }')).getRoles.find((r) => r.label === ROLE);
  if (!role || !person.fieldsList.some((f) => f.name === 'outreachStatus')) throw new Error('role or outreachStatus is missing');
  if (process.argv[2] === 'undo') {
    await saveRights(role.id, idOf, false);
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
  await saveRights(role.id, idOf, true);
  console.log(ROLE, 'may set outreachStatus, change opportunities and read companies');
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
