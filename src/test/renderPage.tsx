import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, parsePath, Route, RouterProvider, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import i18n from '../i18n';
import { AuthContext } from '../contexts/AuthContext';

export type AuthValue = React.ContextType<typeof AuthContext>;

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
    refreshMockSession: vi.fn(),
    checkAccount: vi.fn(async () => ({ kind: 'registered' as const, userId: 'u-1' })),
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
  /** A data router, for pages with a leave guard (useBlocker needs one). */
  dataRouter?: boolean;
}

export function renderPage(
  page: ReactElement,
  { path = '/', url, state, auth, history = [], withToaster = false, dataRouter = false }: Options = {},
) {
  const authValue = makeAuth(auth);
  const entries = [...history, { ...parsePath(url ?? path), state }];
  // For code that reads or writes the cache directly; the pages' hooks are mocked.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const result = render(
    <QueryClientProvider client={queryClient}>
    <AuthContext.Provider value={authValue}>
      {dataRouter ? (
        <RouterProvider
          router={createMemoryRouter(
            [
              { path, element: page },
              { path: '*', element: <LocationProbe /> },
            ],
            { initialEntries: entries, initialIndex: history.length },
          )}
        />
      ) : (
        <MemoryRouter initialEntries={entries}>
          <Routes>
            <Route path={path} element={page} />
            <Route path="*" element={<LocationProbe />} />
          </Routes>
        </MemoryRouter>
      )}
      {withToaster && <Toaster />}
    </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return { ...result, auth: authValue, queryClient };
}
