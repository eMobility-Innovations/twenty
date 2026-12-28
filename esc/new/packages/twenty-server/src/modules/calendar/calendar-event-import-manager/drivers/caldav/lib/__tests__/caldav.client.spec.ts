import { createServer, type Server } from 'http';
import { type AddressInfo } from 'net';

import { CalDAVClient } from 'src/modules/calendar/calendar-event-import-manager/drivers/caldav/lib/caldav.client';

const CALENDAR = '/dav/calendars/work/';

const event = (uid: string, title: string) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//spec//EN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    'DTSTAMP:20270101T000000Z',
    'DTSTART:20270110T090000Z',
    'DTEND:20270110T100000Z',
    `SUMMARY:${title}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');

// Enough of a CalDAV server for one calendar. `listed` is the answer to the
// sync request: name and status. `stored` is what can really be fetched.
type State = {
  token: number;
  listed: [name: string, status: number][];
  stored: Map<string, string>;
  multiGetStatus: number;
};

const response = (href: string, status: number, prop = '') =>
  status === 200
    ? `<d:response><d:href>${href}</d:href><d:propstat><d:prop>${prop}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`
    : `<d:response><d:href>${href}</d:href><d:status>HTTP/1.1 ${status} Gone</d:status></d:response>`;

const answer = (state: State, url: string, body: string): string => {
  if (body.includes('current-user-principal')) {
    return response(
      '/dav/',
      200,
      '<d:current-user-principal><d:href>/dav/me/</d:href></d:current-user-principal>',
    );
  }
  if (body.includes('calendar-home-set')) {
    return response(
      '/dav/me/',
      200,
      '<c:calendar-home-set><d:href>/dav/calendars/</d:href></c:calendar-home-set>',
    );
  }
  if (body.includes('sync-collection')) {
    return state.listed
      .map(([name, status]) => response(`${CALENDAR}${name}.ics`, status))
      .join('');
  }
  if (body.includes('calendar-multiget')) {
    return [...body.matchAll(/href>\s*([^<\s]+)\s*</g)]
      .map(([, href]) => {
        const data = state.stored.get(href.split('/').pop() ?? '');

        return data
          ? response(href, 200, `<c:calendar-data>${data}</c:calendar-data>`)
          : response(href, 404);
      })
      .join('');
  }
  if (url === '/dav/calendars/') {
    return response(
      CALENDAR,
      200,
      `<d:displayname>Work</d:displayname><d:resourcetype><d:collection/><c:calendar/></d:resourcetype><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set><d:sync-token>token-${state.token}</d:sync-token>`,
    );
  }

  return response(url, 200);
};

describe('CalDAVClient.getEvents', () => {
  let server: Server;
  let client: CalDAVClient;
  let state: State;
  let cursor: { syncTokens: Record<string, string> };

  const sync = () =>
    client.getEvents({
      startDate: new Date('2027-01-01T00:00:00Z'),
      endDate: new Date('2028-01-01T00:00:00Z'),
      syncCursor: cursor,
    });

  const titles = (result: Awaited<ReturnType<typeof sync>>) =>
    result.events.map(({ title }) => title).sort();

  beforeEach(async () => {
    state = {
      token: 2,
      listed: [
        ['changed', 200],
        ['new', 200],
      ],
      stored: new Map([
        ['changed.ics', event('changed', 'Changed')],
        ['new.ics', event('new', 'New')],
      ]),
      multiGetStatus: 207,
    };

    server = createServer((request, reply) => {
      let body = '';

      request.on('data', (chunk) => (body += chunk));
      request.on('end', () => {
        if (request.url === '/.well-known/caldav') {
          reply.writeHead(301, { location: '/dav/' }).end();

          return;
        }

        const isMultiGet = body.includes('calendar-multiget');

        reply.writeHead(isMultiGet ? state.multiGetStatus : 207, {
          'content-type': 'application/xml; charset=utf-8',
        });
        reply.end(
          `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${answer(state, request.url ?? '', body)}</d:multistatus>`,
        );
      });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );

    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    client = new CalDAVClient({
      username: 'someone',
      password: 'invented',
      serverUrl: `${origin}/`,
    });
    cursor = { syncTokens: { [`${origin}${CALENDAR}`]: 'token-1' } };
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it.each([404, 410])(
    'should return the other changes when an event was deleted (%i)',
    async (status) => {
      state.listed.push(['deleted', status]);

      const result = await sync();

      expect(titles(result)).toEqual(['Changed', 'New']);
      expect(Object.values(result.syncCursor.syncTokens)).toEqual(['token-2']);
    },
  );

  it('should move the cursor on when the only change is a deleted event', async () => {
    state.listed = [['deleted', 404]];

    const result = await sync();

    expect(result.events).toEqual([]);
    expect(Object.values(result.syncCursor.syncTokens)).toEqual(['token-2']);
  });

  it('should keep the cursor and lose nothing when an event disappears between the two requests', async () => {
    state.listed.push(['vanished', 200]);

    const first = await sync();

    expect(first.events).toEqual([]);
    expect(first.syncCursor).toEqual(cursor);

    state.listed[2] = ['vanished', 404];

    const second = await sync();

    expect(titles(second)).toEqual(['Changed', 'New']);
    expect(Object.values(second.syncCursor.syncTokens)).toEqual(['token-2']);
  });

  it('should keep the cursor when the server fails to send the events', async () => {
    state.multiGetStatus = 500;

    const result = await sync();

    expect(result.events).toEqual([]);
    expect(result.syncCursor).toEqual(cursor);
  });
});
