import { inspect } from 'node:util';

import axios, { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.MAILCHIMP_SERVER_PREFIX = 'us1';
  process.env.MAILCHIMP_API_KEY = 'mailchimp-key';
  process.env.MAILCHIMP_AUDIENCE_ID = 'audience';
  process.env.IS_EMAIL_CONSTRAINT = 'true';
  process.env.IS_PHONE_CONSTRAINT = 'true';
  process.env.UPDATE_PERSON = 'true';
});

import { main } from '../index';

const PRIVATE = ['mailchimp-key', 'Ada', 'Lovelace', 'ada@example', '5550100'];
const event = {
  recordId: 'person-1',
  properties: {
    after: {
      name: { firstName: 'Ada', lastName: 'Lovelace' },
      emails: { primaryEmail: 'ada@example.com' },
      phones: { primaryPhoneNumber: '5550100', primaryPhoneCallingCode: '+44' },
      companyId: null,
    },
  },
} as unknown as Parameters<typeof main>[0];

const contact = (firstName: string) => ({
  id: 'contact-1',
  email_channel: { email: 'ada@example.com' },
  sms_channel: { sms_phone: '+445550100' },
  mergeFields: { FNAME: firstName, LNAME: 'Lovelace' },
});

// Every call of axios ends here, so none leaves the machine.
const request = vi.fn();

axios.defaults.adapter = request;

const answer = (contacts: object[], writeStatus = 200) =>
  request.mockImplementation(async (config) => ({
    status: config.method === 'get' ? 200 : writeStatus,
    data: { enabled_channels: ['Email', 'SMS'], contacts },
    headers: {},
    config,
  }));

let logged: unknown[][];
// Everything a console would print, however deep it lies in an object.
const output = () => inspect(logged, { depth: null, showHidden: true });

beforeEach(() => {
  logged = [];
  for (const level of ['log', 'warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...line) => {
      logged.push(line);
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  request.mockReset();
});

const expectNothingPrivate = () => {
  for (const word of PRIVATE) {
    expect(output()).not.toContain(word);
  }
};

describe('logs of the Mailchimp synchronizer', () => {
  it.each([
    ['is added', [], 200, 'has been successfully added'],
    ['is updated', [contact('Augusta')], 200, 'update in Mailchimp succeeded'],
    ['is not added', [], 202, 'to Mailchimp failed'],
    ['is not updated', [contact('Augusta')], 202, 'update in Mailchimp failed'],
  ])('should name only the id when a person %s', async (_, found, status, line) => {
    answer(found, status);

    await main(event);

    expect(output()).toContain('person-1');
    expect(output()).toContain(line);
    expectNothingPrivate();
  });

  it('should log only the status of a refused request', async () => {
    request.mockImplementation(async (config) => {
      const response = {
        status: 401,
        statusText: 'Unauthorized',
        data: { detail: 'ada@example.com' },
        headers: {},
        config,
      };
      throw new AxiosError('refused', 'ERR_BAD_REQUEST', config, {}, response);
    });

    await main(event);

    expect(logged).toEqual([['Mailchimp request failed: 401']]);
  });

  it('should log only the code when no answer comes', async () => {
    request.mockImplementation(async (config) => {
      throw new AxiosError('no answer', 'ECONNREFUSED', config);
    });

    await main(event);

    expect(logged).toEqual([['Mailchimp request failed: ECONNREFUSED']]);
  });
});
