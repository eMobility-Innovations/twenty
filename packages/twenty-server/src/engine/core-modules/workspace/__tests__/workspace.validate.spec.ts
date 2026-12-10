import { AuthException } from 'src/engine/core-modules/auth/auth.exception';
import { AuthProviderEnum } from 'src/engine/core-modules/workspace/types/workspace.type';
import { type WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { workspaceValidator } from 'src/engine/core-modules/workspace/workspace.validate';

const workspace = (over: Partial<WorkspaceEntity> = {}) =>
  ({
    isGoogleAuthEnabled: false,
    isMicrosoftAuthEnabled: false,
    isPasswordAuthEnabled: false,
    ...over,
  }) as WorkspaceEntity;

describe('workspaceValidator company (keycloak) provider', () => {
  it('always allows Keycloak: the system flag, not the workspace, gates it', () => {
    expect(
      workspaceValidator.isAuthEnabledOrThrow(
        AuthProviderEnum.Keycloak,
        workspace(),
      ),
    ).toBe(true);
  });

  it('still rejects a provider the workspace has switched off', () => {
    expect(() =>
      workspaceValidator.isAuthEnabledOrThrow(
        AuthProviderEnum.Google,
        workspace({ isGoogleAuthEnabled: false }),
      ),
    ).toThrow(AuthException);
  });

  it('honours a provider the workspace has switched on', () => {
    expect(
      workspaceValidator.isAuthEnabledOrThrow(
        AuthProviderEnum.Password,
        workspace({ isPasswordAuthEnabled: true }),
      ),
    ).toBe(true);
  });
});
