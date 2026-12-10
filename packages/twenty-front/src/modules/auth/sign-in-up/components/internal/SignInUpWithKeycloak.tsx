import { useHasMultipleAuthMethods } from '@/auth/sign-in-up/hooks/useHasMultipleAuthMethods';
import { useAuth } from '@/auth/hooks/useAuth';
import { lastAuthenticatedMethodState } from '@/auth/states/lastAuthenticatedMethodState';
import {
  SignInUpStep,
  signInUpStepState,
} from '@/auth/states/signInUpStepState';
import { AuthenticatedMethod } from '@/auth/types/AuthenticatedMethod';
import { useAtomState } from '@/ui/utilities/state/jotai/hooks/useAtomState';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { useLingui } from '@lingui/react/macro';
import { useParams } from 'react-router-dom';
import { MainButton } from 'twenty-ui/components/input';
import { IconLock } from 'twenty-ui/icon';
import { useTheme } from 'twenty-ui/theme';
import { LastUsedPill } from './LastUsedPill';
import { SignInUpSeparator } from './SignInUpSeparator';
import { StyledSsoButtonContainer } from './SignInUpSsoButtonStyles';

export const SignInUpWithKeycloak = () => {
  const theme = useTheme();
  const { t } = useLingui();
  const { workspaceInviteHash } = useParams();
  const { signInWithKeycloak } = useAuth();
  const signInUpStep = useAtomStateValue(signInUpStepState);
  const [lastAuthenticatedMethod, setLastAuthenticatedMethod] = useAtomState(
    lastAuthenticatedMethodState,
  );
  const hasMultipleAuthMethods = useHasMultipleAuthMethods();
  const isLastUsed = lastAuthenticatedMethod === AuthenticatedMethod.KEYCLOAK;

  const handleClick = () => {
    setLastAuthenticatedMethod(AuthenticatedMethod.KEYCLOAK);
    signInWithKeycloak({ workspaceInviteHash });
  };

  return (
    <>
      <StyledSsoButtonContainer>
        <MainButton
          startIcon={<IconLock size={theme.icon.size.md} />}
          onClick={handleClick}
          fullWidth
          variant={signInUpStep === SignInUpStep.Init ? 'solid' : 'outline'}
        >{t`Continue with company login`}</MainButton>
        {isLastUsed && hasMultipleAuthMethods && <LastUsedPill />}
      </StyledSsoButtonContainer>
      <SignInUpSeparator />
    </>
  );
};
