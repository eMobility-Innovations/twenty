import { createHash, generateKeyPairSync, type KeyObject, sign } from 'crypto';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'http';
import { type AddressInfo } from 'net';

import {
  type KeycloakLoginAttempt,
  KeycloakLoginService,
} from 'src/engine/core-modules/auth/keycloak-login/keycloak-login.service';
import { type TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';

const CALLBACK_URL = 'https://crm.example.com/auth/keycloak/redirect';
const CLIENT_ID = 'crm';

const generateRsaKeys = () =>
  generateKeyPairSync('rsa', { modulusLength: 2048 });

const encode = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

const signToken = (payload: Record<string, unknown>, key: KeyObject) => {
  const content = `${encode({ alg: 'RS256', kid: 'k1' })}.${encode(payload)}`;
  const signature = sign('sha256', Buffer.from(content), key);

  return `${content}.${signature.toString('base64url')}`;
};

describe('KeycloakLoginService', () => {
  let server: Server;
  let issuerUrl: string;
  let trustedKey: KeyObject;
  let rogueKey: KeyObject;
  let signingKey: KeyObject;
  let claims: Record<string, unknown>;
  let challenge: string;
  let service: KeycloakLoginService;
  let isEnabled: boolean;

  beforeAll(async () => {
    const trusted = generateRsaKeys();

    trustedKey = trusted.privateKey;
    rogueKey = generateRsaKeys().privateKey;
    const jwk = {
      ...trusted.publicKey.export({ format: 'jwk' }),
      kid: 'k1',
      alg: 'RS256',
      use: 'sig',
    };

    const handle = async (req: IncomingMessage, res: ServerResponse) => {
      const send = (status: number, body: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
      };

      if (req.url === '/.well-known/openid-configuration') {
        return send(200, {
          issuer: issuerUrl,
          authorization_endpoint: `${issuerUrl}/authorize`,
          token_endpoint: `${issuerUrl}/token`,
          jwks_uri: `${issuerUrl}/jwks`,
          id_token_signing_alg_values_supported: ['RS256'],
        });
      }
      if (req.url === '/jwks') {
        return send(200, { keys: [jwk] });
      }

      let body = '';

      for await (const chunk of req) {
        body += chunk;
      }
      const verifier = new URLSearchParams(body).get('code_verifier') ?? '';
      const actual = createHash('sha256').update(verifier).digest('base64url');

      if (actual !== challenge) {
        return send(400, { error: 'invalid_grant' });
      }

      return send(200, {
        access_token: 'access',
        token_type: 'Bearer',
        id_token: signToken(claims, signingKey),
      });
    };

    server = createServer((req, res) => void handle(req, res));
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    issuerUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  beforeEach(() => {
    isEnabled = true;
    signingKey = trustedKey;
    service = new KeycloakLoginService({
      get: (key: string) =>
        ({
          AUTH_KEYCLOAK_ENABLED: isEnabled,
          AUTH_KEYCLOAK_ISSUER_URL: issuerUrl,
          AUTH_KEYCLOAK_CLIENT_ID: CLIENT_ID,
          AUTH_KEYCLOAK_CLIENT_SECRET: 'secret',
          AUTH_KEYCLOAK_CALLBACK_URL: CALLBACK_URL,
        })[key],
    } as unknown as TwentyConfigService);
  });

  const begin = async (): Promise<KeycloakLoginAttempt> => {
    const { authorizationUrl, attempt } = await service.startLogin({
      workspaceId: 'workspace-1',
      action: 'join-workspace',
    });
    const params = new URL(authorizationUrl).searchParams;

    challenge = params.get('code_challenge') ?? '';
    expect(params.get('redirect_uri')).toBe(CALLBACK_URL);
    expect(params.get('code_challenge_method')).toBe('S256');

    const now = Math.floor(Date.now() / 1000);

    claims = {
      iss: issuerUrl,
      aud: CLIENT_ID,
      sub: 'user-1',
      iat: now,
      exp: now + 60,
      nonce: attempt.nonce,
      email: 'person@example.com',
      email_verified: true,
      given_name: 'Ada',
      family_name: 'Lovelace',
    };

    return attempt;
  };

  const finish = (attempt: KeycloakLoginAttempt, state = attempt.state) =>
    service.completeLogin({ code: 'code', state }, attempt);

  it('returns the verified person and keeps the target workspace', async () => {
    const attempt = await begin();

    await expect(finish(attempt)).resolves.toEqual({
      email: 'person@example.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      picture: null,
      workspaceId: 'workspace-1',
      action: 'join-workspace',
    });
  });

  it.each([
    ['an unverified email', { email_verified: false }],
    ['a missing verified flag', { email_verified: undefined }],
    ['a missing email', { email: undefined }],
    ['a token for another application', { aud: 'other-app' }],
    ['a token from another issuer', { iss: 'https://evil.example.com' }],
    ['a replayed nonce', { nonce: 'other' }],
    ['an expired token', { exp: 1 }],
  ])('rejects %s', async (_name, override) => {
    const attempt = await begin();

    claims = { ...claims, ...override };
    await expect(finish(attempt)).rejects.toThrow();
  });

  it('rejects a token signed with an untrusted key', async () => {
    const attempt = await begin();

    signingKey = rogueKey;
    await expect(finish(attempt)).rejects.toThrow();
  });

  it('rejects a callback whose state belongs to another browser', async () => {
    const attempt = await begin();

    await expect(finish(attempt, 'forged')).rejects.toThrow();
  });

  it('rejects a code redeemed with the wrong verifier', async () => {
    const attempt = await begin();

    await expect(
      finish({ ...attempt, codeVerifier: 'x'.repeat(43) }),
    ).rejects.toThrow();
  });

  it('refuses to start when company login is switched off', async () => {
    isEnabled = false;
    await expect(
      service.startLogin({ action: 'join-workspace' }),
    ).rejects.toThrow('Company login is not enabled');
  });
});
