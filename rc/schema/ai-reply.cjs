// RC CRM (rc.crm.fiszu.com): the two AI columns on Person, plus one shared view to work through them.
// `aiReplyState` ("AI state") is written by twenty-ingest, src/rc-replies; `aiReplyAgreed` ("Agree with
// AI") is chosen by a person. Idempotent. Runs inside twenty-rc-server-1 with the one-hour admin key;
// README.md has the steps. The states are the classes in src/rc-replies/reply-class.ts: keep them in step.
const fs = require('fs');
const { token } = JSON.parse(fs.readFileSync('/tmp/rc-key.json'));
const options = (list) => list.map(([value, label, color], position) => ({ value, label, color, position }));
const FIELDS = [
  {
    name: 'aiReplyState', label: 'AI state', type: 'SELECT', icon: 'IconRobot', isNullable: true,
    description: 'What the AI made of their latest reply. A suggestion only: it never changes the outreach status.',
    options: options([
      ['INTERESTED', 'Interested', 'green'],
      ['NOT_NOW', 'Not now', 'yellow'],
      ['NOT_INTERESTED', 'Not interested', 'orange'],
      ['OUT_OF_OFFICE', 'Out of office', 'blue'],
      ['UNSUBSCRIBE', 'Unsubscribe', 'red'],
      ['UNCLEAR', 'Unclear', 'gray'],
    ]),
  },
  {
    // Not a checkbox: "not answered yet" must stay different from "No".
    name: 'aiReplyAgreed', label: 'Agree with AI', type: 'SELECT', icon: 'IconThumbUp', isNullable: true,
    description: 'Was the AI state right? Choose Yes or No. Emptied when a newer reply is sorted.',
    options: options([['YES', 'Yes', 'green'], ['NO', 'No', 'red']]),
  },
];
const COLUMNS = ['name', 'aiReplyState', 'aiReplyAgreed', 'outreachStatus', 'company', 'emails'];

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

async function ensureField(person, field) {
  const existing = person.fieldsList.find((f) => f.name === field.name);
  if (!existing) {
    await gql('mutation($i:CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }',
      { i: { field: { ...field, objectMetadataId: person.id } } });
    console.log(field.name, 'created');
    return;
  }
  console.log(field.name, 'already exists');
  const have = new Set((existing.options || []).map((o) => o.value));
  const missing = field.options.map(({ value }) => value).filter((value) => !have.has(value));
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
      viewId: id, fieldMetadataId: fieldId('aiReplyState'), operand: 'IS_NOT_EMPTY', value: '',
    } });
  }
  console.log(`view "${name}"`, existing ? 'already exists' : 'created', `(${inputs.length} columns added)`);
}

(async () => {
  const before = await personObject();
  for (const field of FIELDS) await ensureField(before, field);
  await ensureView(await personObject(), { name: 'AI check', icon: 'IconRobot', position: 4, groupBy: 'aiReplyAgreed', filter: true });
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
