import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import { deviceStore } from '../lib/deviceStore';
import { ADMIN_IDLE_MS } from '../lib/admin';
import { makeAuth, t } from '../test/renderPage';
import { adminSession } from '../test/adminSession';
import RootLayout from './RootLayout';

const mocks = vi.hoisted(() => ({ logOutAndReload: vi.fn(), adminEnabled: true }));
vi.mock('../components/TopBar', () => ({ default: () => <p>top bar</p> }));
vi.mock('../hooks/usePWAInstall', () => ({
  usePWAInstall: () => ({ isInstallable: false, isInstalled: false, promptInstall: vi.fn() }),
}));
vi.mock('../lib/account', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/account')>()),
  logOutAndReload: mocks.logOutAndReload,
}));
vi.mock('../lib/admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/admin')>()),
  get ADMIN_ENABLED() {
    return mocks.adminEnabled;
  },
}));

function renderLayout(auth = makeAuth({ isLoggedIn: true, userId: 'u-1' }), url: string | { pathname: string; state: unknown } = '/library') {
  const view = render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route element={<RootLayout />}>
            <Route path="/" element={<p>home</p>} />
            <Route path="/library" element={<p>library</p>} />
            <Route path="/login" element={<p>login</p>} />
            <Route path="/register" element={<p>register</p>} />
            <Route path="/terms" element={<p>terms</p>} />
            <Route path="/privacy" element={<p>privacy</p>} />
            <Route path="/admin" element={<p>admin</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return { auth, unmount: view.unmount };
}

describe('RootLayout', () => {
  afterEach(() => {
    mocks.adminEnabled = true;
    mocks.logOutAndReload.mockReset();
    vi.useRealTimers();
  });

  it('renders the page', () => {
    renderLayout();
    expect(screen.getByText('library')).toBeInTheDocument();
  });

  it('shows the top bar on the main page (18) for a parent', () => {
    renderLayout(undefined, '/');
    expect(screen.getByText('top bar')).toBeInTheDocument();
  });

  it('shows the top bar with the menu on Landing (01) too (PROF 2.3)', () => {
    renderLayout(makeAuth(), '/');
    expect(screen.getByText('home')).toBeInTheDocument();
    expect(screen.getByText('top bar')).toBeInTheDocument();
  });

  it('logs out on an auth error: forgets this user and the registration data, then goes to login (SEC-20)', () => {
    deviceStore.setKnownUser();
    deviceStore.setConsent({ terms_version: '2026-10-01', marketing_opt_in: false });
    deviceStore.setChildrenDraft([{ nickname: 'נועה' }]);
    localStorage.setItem('user_id', 'u-1');
    sessionStorage.setItem('active_user_id', 'u-1');
    sessionStorage.setItem('guest_mode', 'true');
    const authChanged = vi.fn();
    window.addEventListener('auth_changed', authChanged);
    renderLayout();

    act(() => void window.dispatchEvent(new Event('auth_error')));
    window.removeEventListener('auth_changed', authChanged);

    expect(screen.getByText('login')).toBeInTheDocument();
    expect(deviceStore.getConsent()).toBeNull();
    expect(deviceStore.getChildrenDraft()).toBeNull();
    expect(deviceStore.isKnownUser()).toBe(true);
    expect(localStorage.getItem('user_id')).toBeNull();
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
    expect(sessionStorage.getItem('guest_mode')).toBeNull();
    expect(authChanged).toHaveBeenCalled();
  });

  it('sends an account that never finished registering back to registration (SIGN 2.1)', () => {
    renderLayout(makeAuth({ needsRegistration: true }));
    expect(screen.getByText('register')).toBeInTheDocument();
  });

  it('keeps the legal pages open to an unfinished registration (PROF 2.6)', () => {
    renderLayout(makeAuth({ needsRegistration: true }), '/privacy');
    expect(screen.getByText('privacy')).toBeInTheDocument();
    expect(screen.getByText('top bar')).toBeInTheDocument();
  });

  it('sends a signed-out saved account home, but not from the legal pages', () => {
    renderLayout(makeAuth({ hasSavedId: true }), '/library');
    expect(screen.getByText('home')).toBeInTheDocument();
    renderLayout(makeAuth({ hasSavedId: true }), '/terms');
    expect(screen.getByText('terms')).toBeInTheDocument();
  });

  it('gives a staff account the admin pages in the menu, only in the web build (ADM 2.1)', () => {
    const staffMenu = { pathname: '/', state: { menu: true } };
    renderLayout(makeAuth({ session: adminSession() }), staffMenu);
    fireEvent.click(screen.getByRole('button', { name: t('menu.admin') }));
    expect(screen.getByText('admin')).toBeInTheDocument();

    renderLayout(makeAuth({ session: adminSession({ role: null }) }), staffMenu);
    mocks.adminEnabled = false;
    renderLayout(makeAuth({ session: adminSession() }), staffMenu);
    expect(screen.queryByRole('button', { name: t('menu.admin') })).not.toBeInTheDocument();
  });

  it('signs a staff account out after 30 minutes with no input, and not a parent (ADM 2.3)', async () => {
    vi.useFakeTimers();
    const parent = renderLayout(makeAuth({ isLoggedIn: true, userId: 'u-1', session: adminSession({ role: null }) }), '/');
    await act(async () => void vi.advanceTimersByTime(ADMIN_IDLE_MS + 60_000));
    expect(mocks.logOutAndReload).not.toHaveBeenCalled();
    parent.unmount();
    renderLayout(makeAuth({ session: adminSession() }), '/');
    await act(async () => void vi.advanceTimersByTime(ADMIN_IDLE_MS + 60_000));
    expect(mocks.logOutAndReload).toHaveBeenCalledExactlyOnceWith('/login?next=%2F');
  });

  it('stops listening once it is gone', () => {
    deviceStore.setConsent({ terms_version: '2026-10-01', marketing_opt_in: false });
    const { unmount } = renderLayout();
    unmount();
    window.dispatchEvent(new Event('auth_error'));
    expect(deviceStore.getConsent()).not.toBeNull();
  });
});
