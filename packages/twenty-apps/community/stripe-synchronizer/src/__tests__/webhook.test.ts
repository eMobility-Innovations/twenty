import { createHmac } from 'node:crypto';

import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.TWENTY_API_KEY = 'twenty-key';
  process.env.STRIPE_API_KEY = 'stripe-key';
});

import stripeFunction, { handler } from '../index';

const SECRET = 'whsec_test';
const body = {
  type: 'customer.subscription.created',
  data: { object: { customer: 'cus_1' } },
};
// Stripe signs the body as it sent it, with its own spaces.
const rawBody = JSON.stringify(body, null, 2);
const now = () => Math.floor(Date.now() / 1000);
const sign = (time: number, text = rawBody, secret = SECRET) =>
  createHmac('sha256', secret).update(`${time}.${text}`).digest('hex');
const send = (header: string | undefined, text: string | undefined = rawBody) =>
  handler({
    body,
    rawBody: text,
    headers: { 'stripe-signature': header },
  } as unknown as Parameters<typeof handler>[0]);

// Every call of axios ends here, so none leaves the machine.
const request = vi.fn();

axios.defaults.adapter = request;

beforeEach(() => {
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', SECRET);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  request.mockImplementation(async (config) => ({
    status: 200,
    data: {},
    headers: {},
    config,
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('Stripe webhook', () => {
  it('should ask the server for the signature header', () => {
    expect(
      stripeFunction.config.httpRouteTriggerSettings?.forwardedRequestHeaders,
    ).toEqual(['stripe-signature']);
  });

  it('should accept a valid signature, also next to an old one', async () => {
    const time = now();

    await send(`t=${time},v1=${'0'.repeat(64)},v1=${sign(time)}`);
    expect(request).toHaveBeenCalled();
  });

  const refused: [string, () => string | undefined][] = [
    ['no signature', () => undefined],
    ['no time', () => `v1=${sign(now())}`],
    ['a signature of another secret', () => `t=${now()},v1=${sign(now(), rawBody, 'other')}`],
    ['a signature of another body', () => `t=${now()},v1=${sign(now(), '{}')}`],
    ['a signature older than five minutes', () => `t=${now() - 301},v1=${sign(now() - 301)}`],
    ['a signature under another scheme', () => `t=${now()},v0=${sign(now())}`],
  ];

  it.each(refused)('should refuse %s', async (_name, getHeader) => {
    await expect(send(getHeader())).rejects.toThrow('Invalid Stripe signature');
    expect(request).not.toHaveBeenCalled();
  });

  it('should refuse every request when no secret is set', async () => {
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', '');
    await expect(
      send(`t=${now()},v1=${sign(now(), rawBody, '')}`),
    ).rejects.toThrow('Invalid Stripe signature');
  });
});
