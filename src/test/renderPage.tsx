import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { vi } from 'vitest';
import i18n from '../i18n';
import { AuthContext } from '../contexts/AuthContext';

type AuthValue = React.ContextType<typeof AuthContext>;

export const t = i18n.t.bind(i18n);

export function makeAuth(overrides: Partial<AuthValue> = {}): AuthValue {
  return {
    session: null,
    user: null,
    userId: null,
    isInitializing: false,
    isLoggedIn: false,
    isGuest: false,
    hasSavedId: false,
    needsRegistration: false,
    enterGuestMode: vi.fn(),
    exitGuestMode: vi.fn(),
    refreshMockSession: vi.fn(),
    ...overrides,
  };
}

/** Shows where the app navigated to, for any path the page under test doesn't own. */
function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location" data-state={JSON.stringify(location.state ?? null)}>
      {location.pathname}
    </div>
  );
}

interface Options {
  /** The route pattern the page is mounted on, e.g. '/read/:storyId'. */
  path?: string;
  /** The URL the test opens. Defaults to `path`. */
  url?: string;
  state?: unknown;
  auth?: Partial<AuthValue>;
  /** Earlier history entries, so going back from the page lands on them. */
  history?: string[];
  /** Renders the toasts, for pages that report errors with react-hot-toast. */
  withToaster?: boolean;
}

export function renderPage(
  page: ReactElement,
  { path = '/', url, state, auth, history = [], withToaster = false }: Options = {},
) {
  const authValue = makeAuth(auth);
  const result = render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={[...history, { pathname: url ?? path, state }]}>
        <Routes>
          <Route path={path} element={page} />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
      {withToaster && <Toaster />}
    </AuthContext.Provider>,
  );
  return { ...result, auth: authValue };
}
