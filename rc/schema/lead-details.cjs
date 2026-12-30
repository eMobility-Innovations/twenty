// RC CRM (rc.crm.fiszu.com): the lead details on Opportunity - `leadType` (B2B / B2C),
// `need` (what they need) and `agentNote` (the agent's free text). Idempotent. Runs inside twenty-rc-server-1 with the
// one-hour admin key from temp-admin-key.cjs; README.md has the steps. An existing field is never
// edited: a SELECT that is missing one of its options is reported and left alone.
const fs = require('fs');
const { token } = JSON.parse(fs.readFileSync('/tmp/rc-key.json'));
const FIELDS = [
  {
    name: 'leadType', label: 'Lead type', type: 'SELECT', icon: 'IconBuildingStore',
    options: [
      { value: 'B2B', label: 'B2B', color: 'blue', position: 0 },
      { value: 'B2C', label: 'B2C', color: 'green', position: 1 },
    ],
  },
  { name: 'need', label: 'What they need', type: 'TEXT', icon: 'IconListDetails' },
  { name: 'agentNote', label: 'Agent note', type: 'TEXT', icon: 'IconNotes' },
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

function report(existing, field) {
  const have = (existing.options ?? []).map((o) => o.value);
  const missing = (field.options ?? []).filter((o) => !have.includes(o.value)).map((o) => o.value);
  console.log(field.name, 'already exists',
    missing.length ? '- missing option(s): ' + missing.join(', ') + ' (left as it is)' : '');
}

(async () => {
  const { objects } = await gql(`{ objects(paging:{first:200}) {
    edges { node { id nameSingular fieldsList { name options } } } } }`);
  const opportunity = objects.edges.map((e) => e.node).find((n) => n.nameSingular === 'opportunity');
  if (!opportunity) throw new Error('no opportunity object in this workspace');
  for (const f of FIELDS) {
    const existing = opportunity.fieldsList.find((x) => x.name === f.name);
    if (existing) { report(existing, f); continue; }
    await gql('mutation($i:CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }',
      { i: { field: { ...f, objectMetadataId: opportunity.id, isNullable: true } } });
    console.log(f.name, 'created');
  }
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });