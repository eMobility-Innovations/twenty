import { isValidOAuthProof } from 'src/utils/oauth-proof';
import { getOAuthRedirectUri } from 'src/utils/oauth-redirect-uri';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

export const OAUTH_TOKEN_PAIRS_PATH = '/oauth/token-pairs';

type ApolloTokenResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
  created_at: number;
};

const getAuthenticationTokenPairs = async (
  code: string,
  clientId: string,
  clientSecret: string,
): Promise<ApolloTokenResponse> => {
  const formData = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId,
    client_secret: clientSecret,
    code: code,
    redirect_uri: getOAuthRedirectUri(),
  });

  const response = await fetch('https://app.apollo.io/api/v1/oauth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formData.toString(),
  });

  if (!response.ok) {
    throw new Error(`Failed to exchange code for tokens: ${response.status}`);
  }

  return response.json();
};

export const handler = async (
  event: RoutePayload<{ code?: unknown; proof?: unknown }>,
): Promise<{ success: true }> => {
  const { code, proof } = event.body ?? {};

  // This route cannot ask for a signed-in user: the browser comes back from
  // Apollo without a token of Twenty. The proof takes its place.
  if (!isValidOAuthProof(proof, process.env.APOLLO_CLIENT_SECRET ?? '')) {
    throw new Error('The sign-in was not started here or has expired');
  }

  if (process.env.APOLLO_ACCESS_TOKEN) {
    throw new Error('Apollo is already connected');
  }

  if (typeof code !== 'string' || code === '') {
    throw new Error('Code is required');
  }

  const apolloClientId = process.env.APOLLO_CLIENT_ID ?? '';
  const apolloClientSecret = process.env.APOLLO_CLIENT_SECRET ?? '';
  const applicationId = process.env.APPLICATION_ID ?? '';

  const metadataClient = new MetadataApiClient({});

  const tokenPairs = await getAuthenticationTokenPairs(
    code,
    apolloClientId,
    apolloClientSecret,
  );

  await metadataClient.mutation({
    updateOneApplicationVariable: {
      __args: {
          key: 'APOLLO_ACCESS_TOKEN',
          value: tokenPairs.access_token,
          applicationId,
        },
    },
  });

   await metadataClient.mutation({
    updateOneApplicationVariable: {
      __args: {
          key: 'APOLLO_REFRESH_TOKEN',
          value: tokenPairs.refresh_token,
          applicationId,
        },
    },
  });
  
  return { success: true };
};

export default defineLogicFunction({
  universalIdentifier: '7ccc63a7-ece1-44c0-adbe-805a1baea03a',
  name: 'get-authentication-token-pairs',
  description: 'Exchanges the Apollo code for tokens and stores them',
  timeoutSeconds: 10,
  handler,
  httpRouteTriggerSettings: {
    path: OAUTH_TOKEN_PAIRS_PATH,
    httpMethod: 'POST',
    isAuthRequired: false,
  },
});
