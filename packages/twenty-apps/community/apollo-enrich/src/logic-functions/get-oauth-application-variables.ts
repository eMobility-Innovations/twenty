import { VERIFY_PAGE_PATH } from 'src/logic-functions/get-verify-page';
import { createOAuthProof } from 'src/utils/oauth-proof';
import { getOAuthRedirectUri } from 'src/utils/oauth-redirect-uri';
import { defineLogicFunction } from 'twenty-sdk/define';

export type OAuthConnection = {
  isConnected: boolean;
  authorizationUrl: string | null;
};

const buildAuthorizationUrl = (): string => {
  const verifyPageUrl = new URL(
    `/s${VERIFY_PAGE_PATH}`,
    process.env.TWENTY_API_URL,
  );

  verifyPageUrl.searchParams.set(
    'proof',
    createOAuthProof(process.env.APOLLO_CLIENT_SECRET ?? ''),
  );

  const parameters = new URLSearchParams({
    client_id: process.env.APOLLO_CLIENT_ID ?? '',
    redirect_uri: getOAuthRedirectUri(),
    // Twenty's oauth-propagator reads the page to return to from the state.
    state: verifyPageUrl.toString(),
    response_type: 'code',
  });

  // Not through URL: Apollo's address has a "#" in front of its path.
  return `${process.env.APOLLO_OAUTH_URL ?? ''}?${parameters}`;
};

// Every signed-in user can call this route, so it never starts a sign-in that
// would replace a connection. To connect again, empty APOLLO_ACCESS_TOKEN in
// the settings of the application first.
export const handler = async (): Promise<OAuthConnection> => {
  const isConnected = Boolean(process.env.APOLLO_ACCESS_TOKEN);

  return {
    isConnected,
    authorizationUrl: isConnected ? null : buildAuthorizationUrl(),
  };
};

export default defineLogicFunction({
  universalIdentifier: 'b7c3e8f1-9d4a-4e2b-8f6c-1a5d3e7b9c2f',
  name: 'get-oauth-application-variables',
  description:
    'Returns whether Apollo is connected and the Apollo OAuth authorization URL',
  timeoutSeconds: 10,
  handler,
  httpRouteTriggerSettings: {
    path: '/oauth/application-variables',
    httpMethod: 'GET',
    isAuthRequired: true,
  },
});
