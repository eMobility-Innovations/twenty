// Runs inside twenty-rc-server-1. mode=create|revoke
const { NestFactory } = require('@nestjs/core');
const { CommandModule } = require('/app/packages/twenty-server/dist/command/command.module');
const { ApiKeyService } = require('/app/packages/twenty-server/dist/engine/core-modules/api-key/services/api-key.service');
const fs = require('fs');
const WS = '577e3cf4-14d7-479c-bc80-1ef6dbf11dbc', ADMIN = '30d692e2-c1c7-435b-afa7-5cb238ddcba5';
(async () => {
  const app = await NestFactory.createApplicationContext(CommandModule, { logger: ['error'] });
  const svc = app.get(ApiKeyService);
  if (process.argv[2] === 'revoke') {
    const { id } = JSON.parse(fs.readFileSync('/tmp/rc-key.json'));
    await svc.revoke(id, WS); fs.unlinkSync('/tmp/rc-key.json'); console.log('revoked', id);
  } else {
    const expiresAt = new Date(Date.now() + 3600e3);
    const key = await svc.create({ name: 'amir-rc-sales-fields-2026-12-14', workspaceId: WS, roleId: ADMIN, expiresAt });
    const { token } = await svc.generateApiKeyToken(WS, key.id, expiresAt);
    fs.writeFileSync('/tmp/rc-key.json', JSON.stringify({ id: key.id, token }), { mode: 0o600 });
    console.log('created', key.id, 'expires', expiresAt.toISOString());
  }
  await app.close(); process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
