// RC CRM: the Lead Generator's API key, on the limited role made by outreach-links.cjs.
// Runs inside twenty-rc-server-1 like temp-admin-key.cjs. Refuses when a live key exists.
// The token is written to /tmp/leadgen-key only: move it to the Lead Generator's host, then delete it.
const DIST = '/app/packages/twenty-server/dist/';
const { NestFactory } = require('@nestjs/core');
const { CommandModule } = require(DIST + 'command/command.module');
const { ApiKeyService } = require(DIST + 'engine/core-modules/api-key/services/api-key.service');
const { RoleService } = require(DIST + 'engine/metadata-modules/role/role.service');
const fs = require('fs');
const WS = '577e3cf4-14d7-479c-bc80-1ef6dbf11dbc', NAME = 'remote-crew-leadgen';
(async () => {
  const app = await NestFactory.createApplicationContext(CommandModule, { logger: ['error'] });
  const keys = app.get(ApiKeyService, { strict: false });
  const roles = await app.get(RoleService, { strict: false }).getWorkspaceRoles(WS);
  const role = roles.find((r) => r.label === NAME);
  if (!role) throw new Error('role ' + NAME + ' is missing: run outreach-links.cjs first');
  if ((await keys.findActiveByWorkspaceId(WS)).some((k) => k.name === NAME)) throw new Error('a live key already exists');
  const expiresAt = new Date('2126-11-11T12:00:00Z'); // as the twenty-ingest key: no silent expiry
  const key = await keys.create({ name: NAME, workspaceId: WS, roleId: role.id, expiresAt });
  const { token } = await keys.generateApiKeyToken(WS, key.id, expiresAt);
  fs.writeFileSync('/tmp/leadgen-key', token, { mode: 0o600 });
  console.log('created', key.id, 'on role', role.id);
  await app.close(); process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
