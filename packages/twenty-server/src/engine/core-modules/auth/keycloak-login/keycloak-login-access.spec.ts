import { AuthService } from 'src/engine/core-modules/auth/services/auth.service';
import { AuthProviderEnum } from 'src/engine/core-modules/workspace/types/workspace.type';

const workspace = { id: 'workspace-1', approvedAccessDomains: [] };
const stranger = {
  email: 'New.Person@example.com',
  picture: null,
  action: 'join-workspace' as const,
  workspaceId: workspace.id,
};

describe('who company login admits', () => {
  const signInUp = jest.fn();

  const buildService = (isEveryoneAllowed: boolean) =>
    Object.assign(Object.create(AuthService.prototype), {
      userService: {
        findUserByEmailWithWorkspaces: jest.fn().mockResolvedValue(null),
      },
      twentyConfigService: {
        get: (key: string) =>
          key === 'AUTH_KEYCLOAK_ALLOW_ALL_USERS' && isEveryoneAllowed,
      },
      findWorkspaceForSignInUp: jest.fn().mockResolvedValue(workspace),
      findInvitationForSignInUp: jest.fn().mockResolvedValue(undefined),
      createSsoConnectedAccountIfFeatureFlagIsOn: jest.fn(),
      loginTokenService: {
        generateLoginToken: jest.fn().mockResolvedValue({ token: 't' }),
      },
      computeRedirectURI: jest.fn().mockReturnValue('signed-in'),
      guardRedirectService: {
        getRedirectErrorUrlAndCaptureExceptions: ({
          error,
        }: {
          error: Error;
        }) => `refused: ${error.message}`,
      },
      workspaceDomainsService: {
        getSubdomainAndCustomDomainFromWorkspaceFallbackOnDefaultSubdomain:
          jest.fn(),
      },
      signInUp,
    }) as AuthService;

  beforeEach(() => {
    signInUp.mockReset();
    signInUp.mockResolvedValue({ user: { id: 'u', email: 'e' }, workspace });
  });

  it('admits anyone with a company login when the setting is on', async () => {
    const result = await buildService(true).signInUpWithSocialSso(
      stranger,
      AuthProviderEnum.Keycloak,
    );

    expect(result).toBe('signed-in');
    expect(signInUp).toHaveBeenCalledWith(
      expect.objectContaining({ workspace }),
    );
  });

  it('refuses an uninvited person when the setting is off', async () => {
    const result = await buildService(false).signInUpWithSocialSso(
      stranger,
      AuthProviderEnum.Keycloak,
    );

    expect(result).toBe('refused: User does not have access to this workspace');
    expect(signInUp).not.toHaveBeenCalled();
  });

  it('does not open the door for other login providers', async () => {
    const result = await buildService(true).signInUpWithSocialSso(
      stranger,
      AuthProviderEnum.Google,
    );

    expect(result).toBe('refused: User does not have access to this workspace');
    expect(signInUp).not.toHaveBeenCalled();
  });
});
