// RC CRM (rc.crm.fiszu.com): `source` on Person and Opportunity, so each lead source can be compared
// through to the meeting. Idempotent. Runs inside twenty-rc-server-1 with the one-hour admin key from
// temp-admin-key.cjs; README.md has the steps. The values are used by twenty-ingest,
// src/rc-leads/lead-source.ts: keep the two in step.
const fs = require('fs');
const { token } = JSON.parse(fs.readFileSync('/tmp/rc-key.json'));
const SOURCES = [['CLAY', 'Clay', 'blue'], ['CLAY_TEST', 'Clay (test data)', 'gray'], ['SELLBIRD', 'sellbird', 'green'], ['MANUAL', 'Added by hand', 'orange']];
const FIELD = {
  name: 'source', label: 'Source', type: 'SELECT', icon: 'IconRoute', isNullable: true,
  description: 'Where this contact came from. The first source keeps the credit.',
  options: SOURCES.map(([value, label, color], position) => ({ value, label, color, position })),
};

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

(async () => {
  const { objects } = await gql(`{ objects(paging:{first:200}) {
    edges { node { id nameSingular fieldsList { name } } } } }`);
  for (const name of ['person', 'opportunity']) {
    const object = objects.edges.map((e) => e.node).find((n) => n.nameSingular === name);
    if (object.fieldsList.some((f) => f.name === FIELD.name)) { console.log(name, 'source already exists'); continue; }
    await gql('mutation($i:CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }',
      { i: { field: { ...FIELD, objectMetadataId: object.id } } });
    console.log(name, 'source created');
  }
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
