// RC CRM (rc.crm.fiszu.com): Youssef's sales pipeline on Opportunity. Idempotent.
const fs = require('fs');
const { token } = JSON.parse(fs.readFileSync('/tmp/rc-key.json'));
const OPP = 'ac0cb12b-9a80-49fa-9c41-d27963612ce0', STAGE = '866edf2b-c178-4b78-bada-6d4adeb7df70';
const SEED = '2026-04-07T22:16:12.356Z'; // Twenty's demo seed batch: every sample record carries this exact stamp
const C = ['gray','sky','blue','gray','green','yellow','red','purple','turquoise','green','orange','sky','blue','purple','green','red','gray'];
const opts = (pairs, colors) => pairs.map(([value, label], i) => ({ value, label, color: (colors||C)[i % (colors||C).length], position: i }));
const STAGES = opts([['NEW','New lead'],['CONTACTED','Contacted'],['FOLLOW_UP_SENT','Follow-up sent'],['NO_REPLY','No reply'],
 ['REPLIED_INTERESTED','Replied – interested'],['REPLIED_NOT_NOW','Replied – not now'],['REPLIED_NOT_INTERESTED','Replied – not interested'],
 ['REFERRED','Referred'],['MEETING_BOOKED','Meeting booked'],['MEETING_HELD','Meeting held'],['NO_SHOW_RESCHEDULED','No-show / rescheduled'],
 ['QUOTE_REQUESTED','Quote requested'],['QUOTE_SENT','Quote sent'],['NEGOTIATION','Negotiation'],['WON','Won'],['LOST','Lost'],['DO_NOT_CONTACT','Do not contact']]);
const NEW_FIELDS = [
 { name: 'contactChannel', label: 'Contact channel', type: 'MULTI_SELECT', icon: 'IconMessages',
   options: opts([['LINKEDIN','LinkedIn'],['EMAIL','Email'],['CALL','Call']], ['blue','green','orange']) },
 { name: 'lostReason', label: 'Lost reason', type: 'SELECT', icon: 'IconThumbDown',
   options: opts([['PRICE','Price'],['TIMING','Timing'],['CHOSE_COMPETITOR','Chose a competitor'],['NO_BUDGET','No budget'],['NO_NEED','No need'],['OTHER','Other']], ['red','yellow','purple','orange','gray','gray']) },
 { name: 'doNotContactReason', label: 'Do-not-contact reason', type: 'SELECT', icon: 'IconBan',
   options: opts([['WRONG_PERSON','Wrong person'],['BOUNCED','Bounced'],['UNSUBSCRIBED','Unsubscribed']], ['gray','red','orange']) },
 { name: 'referredTo', label: 'Referred to', type: 'TEXT', icon: 'IconArrowForwardUp' },
];
async function gql(path, query, variables) {
  const r = await fetch('http://localhost:3000/' + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify({ query, variables }) });
  const j = await r.json(); if (j.errors) throw new Error(path + ': ' + JSON.stringify(j.errors).slice(0, 600)); return j.data;
}
(async () => {
  for (const [plural, Cap] of [['opportunities','Opportunities'],['people','People'],['companies','Companies']]) {
    const all = (await gql('graphql', `{ ${plural}(first:200) { edges { node { id createdAt } } } }`))[plural].edges.map(e => e.node);
    const seed = all.filter(n => n.createdAt === SEED).map(n => n.id);
    console.log(`${plural}: total=${all.length} seed=${seed.length} other=${all.length - seed.length}`);
    if (seed.length) { const d = await gql('graphql', `mutation($ids:[UUID!]!){ destroy${Cap}(filter:{id:{in:$ids}}){ id } }`, { ids: seed }); console.log(`  destroyed ${d['destroy'+Cap].length}`); }
  }
  await gql('metadata', `mutation($i:UpdateOneFieldMetadataInput!){ updateOneField(input:$i){ id } }`,
    { i: { id: STAGE, update: { options: STAGES, defaultValue: "'NEW'" } } });
  console.log('stage: set', STAGES.length, 'options');
  const have = (await gql('metadata', `{ objects(paging:{first:200}) { edges { node { id fieldsList { name } } } } }`)).objects.edges.map(e => e.node).find(n => n.id === OPP).fieldsList.map(f => f.name);
  for (const f of NEW_FIELDS) {
    if (have.includes(f.name)) { console.log(f.name, 'already exists'); continue; }
    await gql('metadata', `mutation($i:CreateOneFieldMetadataInput!){ createOneField(input:$i){ id } }`, { i: { field: { ...f, objectMetadataId: OPP, isNullable: true } } });
    console.log(f.name, 'created');
  }
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
