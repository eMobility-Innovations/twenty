import { Injectable } from '@nestjs/common';

import { type Client, generators, Issuer } from 'openid-client';

import {
  AuthException,
  AuthExceptionCode,
} from 'src/engine/core-modules/auth/auth.exception';
import { type SocialSsoSignInUpActionType } from 'src/engine/core-modules/auth/types/sign-in-up.type';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';

// ESC addition, written against the OpenID Connect specification and the
// openid-client library. It does not use or derive from Twenty's commercially
// licensed SSO files.

export type KeycloakLoginContext = {
  workspaceId?: string;
  workspaceInviteHash?: string;
  returnToPath?: string;
  action: SocialSsoSignInUpActionType;
};

export type KeycloakLoginAttempt = {
  state: string;
  nonce: string;
  codeVerifier: string;
  context: KeycloakLoginContext;
};

export type KeycloakUser = KeycloakLoginContext & {
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  picture: string | null;
};

@Injectable()
export class KeycloakLoginService {
  private client: Client | null = null;

  constructor(private readonly twentyConfigService: TwentyConfigService) {}

  isEnabled(): boolean {
    return this.twentyConfigService.get('AUTH_KEYCLOAK_ENABLED') === true;
  }

  async startLogin(
    context: KeycloakLoginContext,
  ): Promise<{ authorizationUrl: string; attempt: KeycloakLoginAttempt }> {
    const client = await this.getClient();
    const attempt: KeycloakLoginAttempt = {
      state: generators.state(),
      nonce: generators.nonce(),
      codeVerifier: generators.codeVerifier(),
      context,
    };

    const authorizationUrl = client.authorizationUrl({
      scope: 'openid email profile',
      state: attempt.state,
      nonce: attempt.nonce,
      code_challenge: generators.codeChallenge(attempt.codeVerifier),
      code_challenge_method: 'S256',
    });

    return { authorizationUrl, attempt };
  }

  async completeLogin(
    callbackQuery: Record<string, string>,
    attempt: KeycloakLoginAttempt,
  ): Promise<KeycloakUser> {
    const client = await this.getClient();

    // Verifies state, nonce, PKCE, ID token signature, issuer, audience, expiry.
    const tokens = await client.callback(
      this.twentyConfigService.get('AUTH_KEYCLOAK_CALLBACK_URL'),
      callbackQuery,
      {
        state: attempt.state,
        nonce: attempt.nonce,
        code_verifier: attempt.codeVerifier,
        response_type: 'code',
      },
    );
    const claims = tokens.claims();

    // Accounts are matched on email, so an unverified one must never pass.
    if (!claims.email || claims.email_verified !== true) {
      throw new AuthException(
        'Company login did not return a verified email address',
        AuthExceptionCode.EMAIL_NOT_VERIFIED,
      );
    }

    return {
      ...attempt.context,
      email: claims.email,
      firstName: claims.given_name,
      lastName: claims.family_name,
      picture: claims.picture ?? null,
    };
  }

  private async getClient(): Promise<Client> {
    if (!this.isEnabled()) {
      throw new AuthException(
        'Company login is not enabled',
        AuthExceptionCode.OAUTH_ACCESS_DENIED,
      );
    }

    if (this.client) {
      return this.client;
    }

    const issuer = await Issuer.discover(
      this.twentyConfigService.get('AUTH_KEYCLOAK_ISSUER_URL'),
    );

    this.client = new issuer.Client({
      client_id: this.twentyConfigService.get('AUTH_KEYCLOAK_CLIENT_ID'),
      client_secret: this.twentyConfigService.get(
        'AUTH_KEYCLOAK_CLIENT_SECRET',
      ),
      redirect_uris: [
        this.twentyConfigService.get('AUTH_KEYCLOAK_CALLBACK_URL'),
      ],
      response_types: ['code'],
    });

    return this.client;
  }
}
