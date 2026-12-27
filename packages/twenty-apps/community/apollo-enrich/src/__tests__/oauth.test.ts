import { createHmac } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mutation = vi.fn();

vi.mock('twenty-client-sdk/metadata', () => ({
  MetadataApiClient: class {
    mutation = mutation;
  },
}));

import exchangeFunction, {
  handler as exchange,
} from 'src/logic-functions/get-authentication-token-pairs';
import connectionFunction, {
  handler as getConnection,
} from 'src/logic-functions/get-oauth-application-variables';
import { createOAuthProof } from 'src/utils/oauth-proof';

const SECRET = 'client-secret';
const fetchMock = vi.fn();

const post = (body: unknown) =>
  exchange({ body } as Parameters<typeof exchange>[0]);

beforeEach(() => {
  vi.stubEnv('APOLLO_CLIENT_ID', 'client-id');
  vi.stubEnv('APOLLO_CLIENT_SECRET', SECRET);
  vi.stubEnv('APOLLO_OAUTH_URL', 'https://app.apollo.io/#/oauth/authorize');
  vi.stubEnv('APOLLO_REGISTERED_URL', 'https://crm.example.com');
  vi.stubEnv('APOLLO_ACCESS_TOKEN', '');
  vi.stubEnv('TWENTY_API_URL', 'https://crm.example.com');
  vi.stubEnv('APPLICATION_ID', 'application-id');
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({
      access_token: 'new-access-token',
      refresh_token: 'new-refresh-token',
    }),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('Apollo connection route', () => {
  it('should be open to signed-in users only', () => {
    expect(
      connectionFunction.config.httpRouteTriggerSettings?.isAuthRequired,
    ).toBe(true);
  });

  it('should not return the client secret', async () => {
    expect(JSON.stringify(await getConnection())).not.toContain(SECRET);
  });

  it('should return no token and no new sign-in when connected', async () => {
    vi.stubEnv('APOLLO_ACCESS_TOKEN', 'stored-access-token');
    vi.stubEnv('APOLLO_REFRESH_TOKEN', 'stored-refresh-token');
    const connection = await getConnection();
    const text = JSON.stringify(connection);

    expect(connection).toEqual({ isConnected: true, authorizationUrl: null });

    expect(text).not.toContain('stored-access-token');
    expect(text).not.toContain('stored-refresh-token');
  });

  it('should give a state that leads back to a valid exchange', async () => {
    const { authorizationUrl } = await getConnection();
    const [address, parameters] = (authorizationUrl ?? '').split('?');
    const state = new URLSearchParams(parameters).get('state') ?? '';
    // Twenty's oauth-propagator decodes the state once more.
    const returnUrl = new URL(decodeURIComponent(state));

    expect(address).toBe('https://app.apollo.io/#/oauth/authorize');
    expect(returnUrl.origin + returnUrl.pathname).toBe(
      'https://crm.example.com/s/oauth/verify',
    );
    await expect(
      post({ code: 'code', proof: returnUrl.searchParams.get('proof') }),
    ).resolves.toEqual({ success: true });
  });
});

describe('Apollo code exchange', () => {
  it('should not be reachable by a link', () => {
    expect(exchangeFunction.config.httpRouteTriggerSettings?.httpMethod).toBe(
      'POST',
    );
  });

  const refused: [string, () => unknown][] = [
    ['no proof', () => undefined],
    ['an invented proof', () => `${Date.now() + 60_000}.nonce.signature`],
    ['a proof of another secret', () => createOAuthProof('other-secret')],
    [
      'a proof with a later end',
      () => {
        const [end, ...rest] = createOAuthProof(SECRET).split('.');

        return [Number(end) + 1, ...rest].join('.');
      },
    ],
  ];

  it.each(refused)('should refuse %s', async (_name, getProof) => {
    await expect(post({ code: 'code', proof: getProof() })).rejects.toThrow(
      'not started here',
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mutation).not.toHaveBeenCalled();
  });

  it('should refuse a proof of another installation', async () => {
    const proof = createOAuthProof(SECRET);

    vi.stubEnv('APPLICATION_ID', 'other-application-id');
    await expect(post({ code: 'code', proof })).rejects.toThrow(
      'not started here',
    );
  });

  it('should refuse a proof after ten minutes', async () => {
    vi.useFakeTimers();
    const proof = createOAuthProof(SECRET);

    vi.advanceTimersByTime(10 * 60 * 1000);
    await expect(post({ code: 'code', proof })).rejects.toThrow('expired');
  });

  it('should refuse every proof when no client secret is set', async () => {
    vi.stubEnv('APOLLO_CLIENT_SECRET', '');
    expect(() => createOAuthProof('')).toThrow('not set');

    // Anybody can sign with an empty secret.
    const payload = `${Date.now() + 60_000}.nonce`;
    const signature = createHmac('sha256', '')
      .update(`apollo-oauth-proof:application-id:${payload}`)
      .digest('base64url');

    await expect(
      post({ code: 'code', proof: `${payload}.${signature}` }),
    ).rejects.toThrow('not started here');
  });

  it('should not replace a connection', async () => {
    vi.stubEnv('APOLLO_ACCESS_TOKEN', 'stored-access-token');
    await expect(
      post({ code: 'code', proof: createOAuthProof(SECRET) }),
    ).rejects.toThrow('already connected');
    expect(mutation).not.toHaveBeenCalled();
  });

  it('should store the tokens and return none', async () => {
    const result = await post({
      code: 'code',
      proof: createOAuthProof(SECRET),
    });

    expect(result).toEqual({ success: true });
    expect(mutation).toHaveBeenCalledTimes(2);
    expect(
      new URLSearchParams(fetchMock.mock.calls[0][1].body).get('redirect_uri'),
    ).toBe('https://crm.example.com/auth/oauth-propagator/callback');
  });
});
