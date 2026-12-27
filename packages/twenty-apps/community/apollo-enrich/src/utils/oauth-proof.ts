import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const PROOF_LIFETIME_MS = 10 * 60 * 1000;

const sign = (payload: string, clientSecret: string): string =>
  createHmac('sha256', clientSecret)
    .update(
      // The installation, because workspaces can share one Apollo client.
      `apollo-oauth-proof:${process.env.APPLICATION_ID ?? ''}:${payload}`,
    )
    .digest('base64url');

// Shows that the sign-in was started from this workspace by a signed-in user.
export const createOAuthProof = (clientSecret: string): string => {
  if (clientSecret === '') {
    throw new Error('APOLLO_CLIENT_SECRET is not set');
  }

  const payload = `${Date.now() + PROOF_LIFETIME_MS}.${randomBytes(16).toString('base64url')}`;

  return `${payload}.${sign(payload, clientSecret)}`;
};

export const isValidOAuthProof = (
  proof: unknown,
  clientSecret: string,
): boolean => {
  if (typeof proof !== 'string' || clientSecret === '') {
    return false;
  }

  const [expiresAt, nonce, signature, ...rest] = proof.split('.');

  if (!expiresAt || !nonce || !signature || rest.length > 0) {
    return false;
  }

  const expected = Buffer.from(sign(`${expiresAt}.${nonce}`, clientSecret));
  const actual = Buffer.from(signature);

  return (
    actual.length === expected.length &&
    timingSafeEqual(actual, expected) &&
    Number(expiresAt) > Date.now()
  );
};
