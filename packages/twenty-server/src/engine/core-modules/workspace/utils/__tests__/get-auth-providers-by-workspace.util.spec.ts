import {
  IdentityProviderType,
  SsoIdentityProviderStatus,
} from 'src/engine/core-modules/sso/workspace-sso-identity-provider.entity';
import { getAuthProvidersByWorkspace } from 'src/engine/core-modules/workspace/utils/get-auth-providers-by-workspace.util';

describe('getAuthProvidersByWorkspace', () => {
  const mockWorkspace = {
    isGoogleAuthEnabled: true,
    isPasswordAuthEnabled: true,
    isMicrosoftAuthEnabled: false,
    workspaceSsoIdentityProviders: [
      {
        id: 'sso1',
        name: 'SSO Provider 1',
        type: IdentityProviderType.SAML,

        status: SsoIdentityProviderStatus.Active,
        issuer: 'sso1.example.com',
      },
    ],
  };

  it('should return correct auth providers for given workspace', () => {
    const result = getAuthProvidersByWorkspace({
      workspace: mockWorkspace,
      systemEnabledProviders: {
        google: true,
        magicLink: false,
        keycloak: false,
        password: true,
        microsoft: true,
        sso: [],
      },
    });

    expect(result).toEqual({
      google: true,
      magicLink: false,
      keycloak: false,
      password: true,
      microsoft: false,
      sso: [
        {
          id: 'sso1',
          name: 'SSO Provider 1',
          type: IdentityProviderType.SAML,

          status: SsoIdentityProviderStatus.Active,
          issuer: 'sso1.example.com',
        },
      ],
    });
  });

  it('passes the system-wide company (keycloak) flag straight through', () => {
    const base = {
      google: false,
      magicLink: false,
      password: false,
      microsoft: false,
      sso: [],
    };

    expect(
      getAuthProvidersByWorkspace({
        workspace: { ...mockWorkspace, workspaceSsoIdentityProviders: [] },
        systemEnabledProviders: { ...base, keycloak: true },
      }).keycloak,
    ).toBe(true);

    expect(
      getAuthProvidersByWorkspace({
        workspace: { ...mockWorkspace, workspaceSsoIdentityProviders: [] },
        systemEnabledProviders: { ...base, keycloak: false },
      }).keycloak,
    ).toBe(false);
  });

  it('should handle workspace with no SSO providers', () => {
    const result = getAuthProvidersByWorkspace({
      workspace: { ...mockWorkspace, workspaceSsoIdentityProviders: [] },
      systemEnabledProviders: {
        google: true,
        magicLink: false,
        keycloak: false,
        password: true,
        microsoft: true,
        sso: [],
      },
    });

    expect(result).toEqual({
      google: true,
      magicLink: false,
      keycloak: false,
      password: true,
      microsoft: false,
      sso: [],
    });
  });

  it('should disable Microsoft auth if isMicrosoftAuthEnabled is false', () => {
    const result = getAuthProvidersByWorkspace({
      workspace: { ...mockWorkspace, isMicrosoftAuthEnabled: false },
      systemEnabledProviders: {
        google: true,
        magicLink: false,
        keycloak: false,
        password: true,
        microsoft: true,
        sso: [],
      },
    });

    expect(result).toEqual({
      google: true,
      magicLink: false,
      keycloak: false,
      password: true,
      microsoft: false,
      sso: [
        {
          id: 'sso1',
          name: 'SSO Provider 1',
          type: IdentityProviderType.SAML,

          status: SsoIdentityProviderStatus.Active,
          issuer: 'sso1.example.com',
        },
      ],
    });
  });
});
