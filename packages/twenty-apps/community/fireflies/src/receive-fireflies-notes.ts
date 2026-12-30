import { type RoutePayload, defineLogicFunction } from 'twenty-sdk/define';
import type { ProcessResult } from './types';
import { WebhookHandler } from './webhook-handler';

export const main = async (
  params: unknown,
  headers?: Record<string, string>,
): Promise<ProcessResult> => {
  const handler = new WebhookHandler();
  return handler.handle(params, headers);
};

// The signature covers the raw body. It is set last, so that a request header
// named "body" cannot take its place.
export const handler = async (event: RoutePayload): Promise<ProcessResult> =>
  main(event.body, {
    ...(event.headers as Record<string, string>),
    body: event.rawBody ?? JSON.stringify(event.body),
  });

export default defineLogicFunction({
  universalIdentifier: '2d3ea303-667c-4bbe-9e3d-db6ffb9d6c74',
  name: 'receive-fireflies-notes',
  description:
    'Receives Fireflies webhooks, fetches meeting summaries, and stores them in Twenty.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/webhook/fireflies',
    httpMethod: 'POST',
    isAuthRequired: false,
    forwardedRequestHeaders: ['x-hub-signature'],
  },
});
