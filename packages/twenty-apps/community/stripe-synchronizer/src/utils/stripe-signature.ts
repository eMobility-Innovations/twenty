import { createHmac, timingSafeEqual } from 'node:crypto';

const TOLERANCE_SECONDS = 5 * 60;

const isSame = (actual: string, expected: string): boolean => {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);

  return left.length === right.length && timingSafeEqual(left, right);
};

// https://docs.stripe.com/webhooks#verify-manually
export const isValidStripeSignature = (
  rawBody: string | undefined,
  header: string | undefined,
  secret: string,
): boolean => {
  if (!rawBody || !header || !secret) {
    return false;
  }

  const parts = header.split(',').map((part) => part.trim().split('='));
  const timestamp = parts.find(([key]) => key === 't')?.[1] ?? '';
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));

  if (timestamp === '' || !(age <= TOLERANCE_SECONDS)) {
    return false;
  }

  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');

  return parts.some(([key, value]) => key === 'v1' && isSame(value ?? '', expected));
};
