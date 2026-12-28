export const getOAuthRedirectUri = (): string =>
  new URL(
    '/auth/oauth-propagator/callback',
    process.env.APOLLO_REGISTERED_URL,
  ).toString();
