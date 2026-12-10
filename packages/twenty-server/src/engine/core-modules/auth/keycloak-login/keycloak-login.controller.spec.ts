import { type Response } from 'express';

import { KeycloakLoginController } from 'src/engine/core-modules/auth/keycloak-login/keycloak-login.controller';
import { AuthProviderEnum } from 'src/engine/core-modules/workspace/types/workspace.type';

const attempt = {
  state: 's',
  nonce: 'n',
  codeVerifier: 'v',
  context: { workspaceId: 'workspace-1', action: 'join-workspace' },
};

describe('KeycloakLoginController', () => {
  const next = jest.fn();
  const keycloakLoginService = {
    isEnabled: jest.fn(),
    startLogin: jest.fn(),
    completeLogin: jest.fn(),
  };
  const authService = { signInUpWithSocialSso: jest.fn() };
  const guardRedirectService = {
    getRedirectErrorUrlAndCaptureExceptions: jest.fn(
      ({ error }: { error: Error }) => `/verify?e=${error.message}`,
    ),
  };
  const redirect = jest.fn();
  const res = { redirect } as unknown as Response;
  // oxlint-disable-next-line typescript/no-explicit-any
  let req: any;
  let controller: KeycloakLoginController;

  beforeEach(() => {
    jest.clearAllMocks();
    req = { session: {} };
    keycloakLoginService.isEnabled.mockReturnValue(true);
    controller = new KeycloakLoginController(
      keycloakLoginService as never,
      authService as never,
      guardRedirectService as never,
      {
        getSubdomainAndCustomDomainFromWorkspaceFallbackOnDefaultSubdomain:
          jest.fn(),
      } as never,
    );
    keycloakLoginService.startLogin.mockResolvedValue({
      authorizationUrl: 'https://auth.example.com/authorize',
      attempt,
    });
  });

  it('sends the browser to the company login and remembers the attempt', async () => {
    await controller.start({ workspaceId: 'workspace-1' }, req, res);

    expect(req.session.keycloakLogin).toBe(attempt);
    expect(redirect).toHaveBeenCalledWith('https://auth.example.com/authorize');
  });

  it('refuses to start without a workspace, so no stray account is created', async () => {
    await controller.start({}, req, res);

    expect(keycloakLoginService.startLogin).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith(
      '/verify?e=Company login needs a workspace',
    );
  });

  it('signs the person in and makes the attempt single use', async () => {
    req.session.keycloakLogin = attempt;
    keycloakLoginService.completeLogin.mockResolvedValue({ email: 'a@b.c' });
    authService.signInUpWithSocialSso.mockResolvedValue('/verify?ok');

    await controller.callback({ code: 'c', state: 's' }, req, res, next);
    expect(authService.signInUpWithSocialSso).toHaveBeenCalledWith(
      { email: 'a@b.c' },
      AuthProviderEnum.Keycloak,
    );
    expect(redirect).toHaveBeenLastCalledWith('/verify?ok');

    await controller.callback({ code: 'c', state: 's' }, req, res, next);
    expect(authService.signInUpWithSocialSso).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenLastCalledWith(
      '/verify?e=Company login expired, please try again',
    );
  });

  it('leaves the address to Twenty when company login is off', async () => {
    keycloakLoginService.isEnabled.mockReturnValue(false);

    await controller.callback({ code: 'c', state: 's' }, req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(redirect).not.toHaveBeenCalled();
  });

  it('never shows internal error details to the browser', async () => {
    req.session.keycloakLogin = attempt;
    keycloakLoginService.completeLogin.mockRejectedValue(
      new Error('client_secret rejected'),
    );
    jest.spyOn(controller['logger'], 'error').mockImplementation();

    await controller.callback({ code: 'c', state: 's' }, req, res, next);

    expect(authService.signInUpWithSocialSso).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith(
      '/verify?e=Company login failed, please try again',
    );
  });
});
