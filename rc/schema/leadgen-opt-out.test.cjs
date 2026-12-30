// Run: node --test rc/schema/leadgen-opt-out.test.cjs
// A stand-in CRM that, like the real one, replaces a role's whole list of object rights on every save.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SOURCE = fs.readFileSync(path.join(__dirname, 'leadgen-opt-out.cjs'), 'utf8');
const NAMES = ['person', 'company', 'opportunity', 'note'];
const right = (name, update) => ({ objectMetadataId: name, canReadObjectRecords: true, canUpdateObjectRecords: update });

function answer(crm, query, variables) {
  if (query.includes('objects(')) {
    return { objects: { edges: crm.objects.map((n) => ({ node: { id: n, nameSingular: n,
      fieldsList: ['name', 'outreachStatus', 'updatedAt', 'updatedBy'].map((f) => ({ id: f, name: f })) } })) } };
  }
  if (query.includes('getRoles')) return { getRoles: [{ id: 'role', label: 'remote-crew-leadgen' }] };
  if (query.includes('upsertObjectPermissions')) crm.rights = variables.i.objectPermissions;
  if (query.includes('upsertFieldPermissions')) crm.locked = variables.i.fieldPermissions.map((f) => f.fieldMetadataId);
  return {};
}

function run(crm, ...args) {
  return new Promise((resolve) => {
    const done = (code) => resolve({ code, crm });
    vm.runInNewContext(SOURCE, {
      require: (name) => (name === 'fs' ? { readFileSync: () => '{"token":"t"}' } : require(name)),
      process: { argv: ['node', 'script', ...args], exit: done },
      console: { log: () => {}, error: () => {} },
      fetch: async (_url, { body }) => {
        const { query, variables } = JSON.parse(body);
        return { json: async () => ({ data: answer(crm, query, variables) }) };
      },
    });
    setTimeout(() => done(0), 50);
  });
}

const start = (objects = NAMES) => ({ objects, rights: [right('opportunity', true), right('company', false), right('person', false)] });
const summary = (crm) => Object.fromEntries(crm.rights.map((r) => {
  assert.strictEqual(r.canReadObjectRecords, true);
  return [r.objectMetadataId, r.canUpdateObjectRecords];
}));

test('letting the role edit people keeps opportunities and companies', async () => {
  const { code, crm } = await run(start());
  assert.strictEqual(code, 0);
  assert.deepStrictEqual(summary(crm), { opportunity: true, company: false, person: true });
  assert.deepStrictEqual([...crm.locked], ['name']);
});

test('it repairs a role that has lost opportunities and companies', async () => {
  const { crm } = await run({ ...start(), rights: [right('person', true)] });
  assert.deepStrictEqual(summary(crm), { opportunity: true, company: false, person: true });
});

test('undo makes people read-only and keeps the rest', async () => {
  const { crm } = await run(start(), 'undo');
  assert.deepStrictEqual(summary(crm), { opportunity: true, company: false, person: false });
});

test('it changes nothing when an object is missing', async () => {
  const { code, crm } = await run(start(['person', 'company']));
  assert.strictEqual(code, 1);
  assert.deepStrictEqual(summary(crm), { opportunity: true, company: false, person: false });
});
