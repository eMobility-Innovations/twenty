import {
  Controller,
  Get,
  Logger,
  Next,
  Query,
  Req,
  Res,
  UseFilters,
  UseGuards,
} from '@nestjs/common';

import { type NextFunction, type Request, type Response } from 'express';
import { type SessionData } from 'express-session';
import { ApiPath, AppPath } from 'twenty-shared/types';

import {
  AuthException,
  AuthExceptionCode,
} from 'src/engine/core-modules/auth/auth.exception';
import { AuthRestApiExceptionFilter } from 'src/engine/core-modules/auth/filters/auth-rest-api-exception.filter';
import {
  type KeycloakLoginAttempt,
  KeycloakLoginService,
} from 'src/engine/core-modules/auth/keycloak-login/keycloak-login.service';
import { AuthService } from 'src/engine/core-modules/auth/services/auth.service';
import { WorkspaceDomainsService } from 'src/engine/core-modules/domain/workspace-domains/services/workspace-domains.service';
import { GuardRedirectService } from 'src/engine/core-modules/guard-redirect/services/guard-redirect.service';
import { AuthProviderEnum } from 'src/engine/core-modules/workspace/types/workspace.type';
import { NoPermissionGuard } from 'src/engine/guards/no-permission.guard';
import { PublicEndpointGuard } from 'src/engine/guards/public-endpoint.guard';

type KeycloakSession = Partial<SessionData> & {
  keycloakLogin?: KeycloakLoginAttempt;
};

type KeycloakRequest = Request & { session: KeycloakSession };

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

@Controller(ApiPath.Auth)
@UseFilters(AuthRestApiExceptionFilter)
@UseGuards(PublicEndpointGuard, NoPermissionGuard)
export class KeycloakLoginController {
  private readonly logger = new Logger(KeycloakLoginController.name);

  constructor(
    private readonly keycloakLoginService: KeycloakLoginService,
    private readonly authService: AuthService,
    private readonly guardRedirectService: GuardRedirectService,
    private readonly workspaceDomainsService: WorkspaceDomainsService,
  ) {}

  @Get('keycloak')
  async start(
    @Query() query: Record<string, unknown>,
    @Req() req: KeycloakRequest,
    @Res() res: Response,
  ) {
    try {
      const workspaceId = asString(query.workspaceId);
      const workspaceInviteHash = asString(query.workspaceInviteHash);

      // Without a target workspace a brand-new account would be created.
      if (!workspaceId && !workspaceInviteHash) {
        throw new AuthException(
          'Company login needs a workspace',
          AuthExceptionCode.OAUTH_ACCESS_DENIED,
        );
      }

      const { authorizationUrl, attempt } =
        await this.keycloakLoginService.startLogin({
          workspaceId,
          workspaceInviteHash,
          returnToPath: asString(query.returnToPath),
          action: 'join-workspace',
        });

      req.session.keycloakLogin = attempt;

      return res.redirect(authorizationUrl);
    } catch (error) {
      return res.redirect(this.buildErrorUrl(error));
    }
  }

  // Keycloak already accepts this address for the CRM's client. This controller
  // is registered before Twenty's own, and steps aside when it is switched off.
  @Get('oidc/callback')
  async callback(
    @Query() query: Record<string, string>,
    @Req() req: KeycloakRequest,
    @Res() res: Response,
    @Next() next: NextFunction,
  ) {
    if (!this.keycloakLoginService.isEnabled()) {
      return next();
    }

    try {
      const attempt = req.session.keycloakLogin;

      // Single use: a replayed callback must not find the attempt again.
      delete req.session.keycloakLogin;

      if (!attempt) {
        throw new AuthException(
          'Company login expired, please try again',
          AuthExceptionCode.OAUTH_ACCESS_DENIED,
        );
      }

      const user = await this.keycloakLoginService.completeLogin(
        query,
        attempt,
      );

      return res.redirect(
        await this.authService.signInUpWithSocialSso(
          user,
          AuthProviderEnum.Keycloak,
        ),
      );
    } catch (error) {
      return res.redirect(this.buildErrorUrl(error));
    }
  }

  private buildErrorUrl(error: unknown): string {
    const isExpected = error instanceof AuthException;

    if (!isExpected) {
      this.logger.error(
        'Company login failed',
        error instanceof Error ? error.stack : String(error),
      );
    }

    return this.guardRedirectService.getRedirectErrorUrlAndCaptureExceptions({
      error: isExpected
        ? error
        : new AuthException(
            'Company login failed, please try again',
            AuthExceptionCode.OAUTH_ACCESS_DENIED,
          ),
      workspace:
        this.workspaceDomainsService.getSubdomainAndCustomDomainFromWorkspaceFallbackOnDefaultSubdomain(
          null,
        ),
      pathname: AppPath.Verify,
    });
  }
}
