import { createHmac } from 'crypto';

import receiveFunction, { handler } from '../receive-fireflies-notes';

const payload = { meetingId: 'meeting-1', eventType: 'Transcription completed' };
const sign = (body: string, secret: string) =>
  `sha256=${createHmac('sha256', secret).update(body, 'utf8').digest('hex')}`;
const send = (
  body: object,
  rawBody: string | undefined,
  headers: Record<string, string>,
) =>
  handler({ body, rawBody, headers } as unknown as Parameters<
    typeof handler
  >[0]);

describe('Fireflies webhook access', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      FIREFLIES_API_KEY: 'fireflies-key',
      FIREFLIES_SUMMARY_STRATEGY: 'immediate_only',
    };
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  const expectRefused = async (result: Promise<{ errors?: string[] }>) => {
    expect((await result).errors).toEqual(['Invalid webhook signature']);
    expect(global.fetch).not.toHaveBeenCalled();
  };

  it('should ask the server for the signature header', () => {
    expect(
      receiveFunction.config.httpRouteTriggerSettings?.forwardedRequestHeaders,
    ).toEqual(['x-hub-signature']);
  });

  it('should accept a signature over the raw body', async () => {
    const rawBody = JSON.stringify(payload, null, 2);
    const result = await send(payload, rawBody, {
      'x-hub-signature': sign(rawBody, 'testsecret'),
    });

    expect(result.errors).not.toContain('Invalid webhook signature');
    expect(global.fetch).toHaveBeenCalled();
  });

  it('should make no call for an unsigned request', async () => {
    await expectRefused(send(payload, JSON.stringify(payload), {}));
  });

  it('should refuse a signature when no secret is set', async () => {
    process.env.FIREFLIES_WEBHOOK_SECRET = '';
    const rawBody = JSON.stringify(payload);

    await expectRefused(
      send(payload, rawBody, { 'x-hub-signature': sign(rawBody, '') }),
    );
  });

  it('should refuse a signature of another body', async () => {
    const signedBody = JSON.stringify({ ...payload, meetingId: 'meeting-2' });
    const headers = {
      'x-hub-signature': sign(signedBody, 'testsecret'),
      body: signedBody,
    };

    await expectRefused(send(payload, JSON.stringify(payload), headers));

    // The same, carried inside the payload.
    const wrapped = { headers, body: payload };

    await expectRefused(send(wrapped, JSON.stringify(wrapped), {}));
  });
});
