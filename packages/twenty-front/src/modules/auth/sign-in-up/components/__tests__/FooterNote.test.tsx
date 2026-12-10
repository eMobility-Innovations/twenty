import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { render, screen } from '@testing-library/react';
import { Provider as JotaiProvider } from 'jotai';
import { MemoryRouter } from 'react-router-dom';
import { SOURCE_LOCALE } from 'twenty-shared/translations';

import { FooterNote } from '@/auth/sign-in-up/components/FooterNote';
import {
  jotaiStore,
  resetJotaiStore,
} from '@/ui/utilities/state/jotai/jotaiStore';
import { workspaceAuthProvidersState } from '@/workspace/states/workspaceAuthProvidersState';
import { dynamicActivate } from '~/utils/i18n/dynamicActivate';

jest.mock('@/auth/sign-in-up/hooks/useWorkspaceBypass', () => ({
  useWorkspaceBypass: () => ({
    shouldOfferBypass: true,
    shouldUseBypass: false,
    enableBypass: jest.fn(),
  }),
}));

jest.mock('@/domain-manager/hooks/useIsCurrentLocationOnAWorkspace', () => ({
  useIsCurrentLocationOnAWorkspace: () => ({ isOnAWorkspace: true }),
}));

dynamicActivate(SOURCE_LOCALE);

const renderFooter = (keycloak: boolean, path: string) => {
  resetJotaiStore();
  jotaiStore.set(workspaceAuthProvidersState.atom, {
    google: false,
    magicLink: false,
    keycloak,
    password: false,
    microsoft: false,
    sso: [],
  });

  render(
    <JotaiProvider store={jotaiStore}>
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={[path]}>
          <FooterNote />
        </MemoryRouter>
      </I18nProvider>
    </JotaiProvider>,
  );
};

describe('FooterNote backup login link', () => {
  it('is hidden when company login is on', () => {
    renderFooter(true, '/welcome');
    expect(screen.queryByText('Bypass SSO')).not.toBeInTheDocument();
  });

  it('appears on the emergency address', () => {
    renderFooter(true, '/welcome?emergency-login');
    expect(screen.getByText('Bypass SSO')).toBeInTheDocument();
  });

  it('stays as Twenty ships it when company login is off', () => {
    renderFooter(false, '/welcome');
    expect(screen.getByText('Bypass SSO')).toBeInTheDocument();
  });
});
