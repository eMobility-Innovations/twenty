// RC CRM (rc.crm.fiszu.com): `outreachStatus` on Person, plus two shared views for working with it:
// "Outreach by status" (everybody, grouped) and "Interested". Idempotent. Runs inside
// twenty-rc-server-1 with the one-hour admin key; README.md has the steps. The values are used by
// twenty-ingest, src/rc-leads/outreach-status.ts: keep the two in step.
const fs = require('fs');
const { token } = JSON.parse(fs.readFileSync('/tmp/rc-key.json'));
const STATUSES = [
  ['PROSPECT', 'Prospect', 'gray'],
  ['CONTACTED', 'Contacted', 'blue'],
  ['INTERESTED', 'Interested', 'green'],
  ['NOT_NOW', 'Not now', 'yellow'],
  ['NOT_INTERESTED', 'Not interested', 'orange'],
  ['DO_NOT_CONTACT', 'Do not contact', 'red'],
];
// No default value: a person nobody has judged stays empty instead of looking like a prospect.
const FIELD = {
  name: 'outreachStatus', label: 'Outreach status', type: 'SELECT', icon: 'IconTargetArrow', isNullable: true,
  description: 'Where this person is in our outreach. The import sets Prospect; the Lead tick in Chatwoot sets Interested.',
  options: STATUSES.map(([value, label, color], position) => ({ value, label, color, position })),
};
const COLUMNS = ['name', 'outreachStatus', 'company', 'jobTitle', 'emails', 'linkedinLink', 'source', 'createdAt'];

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

async function personObject() {
  const { objects } = await gql(`{ objects(paging:{first:200}) {
    edges { node { id nameSingular fieldsList { id name options } } } } }`);
  return objects.edges.map((e) => e.node).find((n) => n.nameSingular === 'person');
}

async function ensureField(person) {
  const existing = person.fieldsList.find((f) => f.name === FIELD.name);
  if (!existing) {
    await gql('mutation($i:CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }',
      { i: { field: { ...FIELD, objectMetadataId: person.id } } });
    console.log('outreachStatus created');
    return;
  }
  console.log('outreachStatus already exists');
  const have = new Set((existing.options || []).map((o) => o.value));
  const missing = STATUSES.map(([value]) => value).filter((value) => !have.has(value));
  if (missing.length) console.log('MISSING OPTIONS, not changed:', missing.join(', '));
}

const viewsOf = async (objectId) =>
  (await gql('query($o:String){ getViews(objectMetadataId:$o){ id name viewFields{ fieldMetadataId } viewFilters{ id } } }', { o: objectId })).getViews;

/** Creates what is missing, so a run that died half way is finished by the next one. */
async function ensureView(person, { name, icon, position, groupBy, filter }) {
  const fieldId = (field) => person.fieldsList.find((f) => f.name === field).id;
  const existing = (await viewsOf(person.id)).find((v) => v.name === name);
  const id = existing ? existing.id : (await gql('mutation($i:CreateViewInput!){ createView(input:$i){ id } }', { i: {
    name, icon, position, objectMetadataId: person.id, type: 'TABLE', visibility: 'WORKSPACE',
    ...(groupBy ? { mainGroupByFieldMetadataId: fieldId(groupBy) } : {}),
  } })).createView.id;
  const { viewFields, viewFilters } = (await viewsOf(person.id)).find((v) => v.id === id);
  const shown = new Set(viewFields.map((f) => f.fieldMetadataId));
  const inputs = COLUMNS.map((column, position) => ({
    viewId: id, fieldMetadataId: fieldId(column), position, isVisible: true, size: column === 'name' ? 200 : 160,
  })).filter((column) => !shown.has(column.fieldMetadataId));
  if (inputs.length) await gql('mutation($i:[CreateViewFieldInput!]!){ createManyViewFields(inputs:$i){ id } }', { i: inputs });
  if (filter && viewFilters.length === 0) {
    await gql('mutation($i:CreateViewFilterInput!){ createViewFilter(input:$i){ id } }', { i: {
      viewId: id, fieldMetadataId: fieldId('outreachStatus'), operand: 'IS', value: JSON.stringify([filter]),
    } });
  }
  console.log(`view "${name}"`, existing ? 'already exists' : 'created', `(${inputs.length} columns added)`);
}

(async () => {
  await ensureField(await personObject());
  const person = await personObject();
  // After the stock views: the first one in the order is what People opens on.
  await ensureView(person, { name: 'Outreach by status', icon: 'IconTargetArrow', position: 2, groupBy: 'outreachStatus' });
  await ensureView(person, { name: 'Interested', icon: 'IconHeart', position: 3, filter: 'INTERESTED' });
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
