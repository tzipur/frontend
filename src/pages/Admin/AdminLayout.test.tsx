import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import AdminLayout from './AdminLayout';
import { useAdminShell } from './lib/shell';
import { AuthContext } from '../../contexts/AuthContext';
import { makeAuth, t } from '../../test/renderPage';
import { adminSession } from '../../test/adminSession';
import { ADMIN_IDLE_MS } from '../../lib/admin';
import { deviceStore } from '../../lib/deviceStore';
import { setLanguage } from '../../lib/language';
import type { AdminFailure } from '../../api/admin';
import type { AuthValue } from '../../test/renderPage';

const mocks = vi.hoisted(() => ({
  logOutAndReload: vi.fn(),
  signOutOnDevice: vi.fn(),
}));
vi.mock('../../lib/account', () => mocks);

let failure: AdminFailure = { kind: 'mfa' };
let retry = vi.fn();

/** A page inside the frame, with a button that reports `failure` as a page would. */
function Page() {
  const { fail, canCall } = useAdminShell();
  return (
    <>
      <h1>users page</h1>
      <span data-testid="can-call">{String(canCall)}</span>
      <button type="button" onClick={() => fail(failure, { retry })}>
        fail
      </button>
    </>
  );
}

function Where() {
  const location = useLocation();
  return <div data-testid="where">{location.pathname + location.search}</div>;
}

async function renderAdmin(session: Session | null, url = '/admin/users', auth: Partial<AuthValue> = {}) {
  const router = createMemoryRouter(
    [
      {
        path: '/admin',
        element: <AdminLayout />,
        children: [
          { path: 'users', element: <Page /> },
          { path: 'mfa', element: <h1>mfa page</h1> },
        ],
      },
      { path: '*', element: <Where /> },
    ],
    { initialEntries: [url] },
  );
  render(
    <AuthContext.Provider value={makeAuth({ session, isLoggedIn: false, ...auth })}>
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  );
  await act(async () => {});
  return router;
}

const where = () => screen.getByTestId('where');
const pressFail = async (next: AdminFailure) => {
  failure = next;
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'fail' })));
};

describe('AdminLayout (ADM 2.1-2.3, 3.5)', () => {
  beforeEach(() => {
    mocks.logOutAndReload.mockReset().mockResolvedValue(undefined);
    mocks.signOutOnDevice.mockReset().mockResolvedValue(undefined);
    retry = vi.fn();
  });
  afterEach(() => {
    document.head.querySelectorAll('meta[name="robots"]').forEach((meta) => meta.remove());
  });

  it('sends a visitor without a session to Login, with the way back', async () => {
    await renderAdmin(null, '/admin/users?q=dana');
    expect(where()).toHaveTextContent('/login?next=%2Fadmin%2Fusers%3Fq%3Ddana');
  });

  it('shows a parent or a guest the plain not-found page', async () => {
    await renderAdmin(adminSession({ role: null }));
    expect(screen.getByRole('heading', { name: t('components.notFound.title') })).toBeInTheDocument();
    expect(screen.queryByText('users page')).not.toBeInTheDocument();
  });

  it('asks staff without a fresh code for one (37)', async () => {
    const router = await renderAdmin(adminSession({ codeAgeHours: 13 }), '/admin/users?page=2');
    expect(screen.getByRole('heading', { name: 'mfa page' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?next=%2Fadmin%2Fusers%3Fpage%3D2');
  });

  it('opens 37 itself without a fresh code', async () => {
    await renderAdmin(adminSession({ codeAgeHours: null }), '/admin/mfa');
    expect(screen.getByRole('heading', { name: 'mfa page' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('shows the page with the side menu, the email and noindex', async () => {
    await renderAdmin(adminSession());
    expect(screen.getByRole('heading', { name: 'users page' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: t('admin.nav.label') });
    expect(nav).toHaveTextContent(t('admin.nav.users'));
    expect(nav).toHaveTextContent(t('admin.nav.faults'));
    expect(screen.getByRole('link', { name: t('admin.nav.metrics') })).toHaveAttribute('href', '/admin/metrics');
    expect(screen.getByRole('link', { name: t('admin.nav.operations') })).toHaveAttribute('href', '/admin/operations');
    expect(nav).toHaveTextContent('staff@example.com');
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    expect(screen.getByTestId('can-call')).toHaveTextContent('true');
  });

  it('turns the frame round for the language chosen in the menu, and has no picker of its own', async () => {
    await renderAdmin(adminSession());
    const nav = screen.getByRole('navigation', { name: t('admin.nav.label') });
    expect(nav.parentElement).toHaveAttribute('dir', 'rtl');
    expect(screen.queryByRole('button', { name: 'English' })).not.toBeInTheDocument();
    await act(async () => setLanguage('en'));
    expect(screen.getByRole('navigation', { name: 'Admin navigation' }).parentElement).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('link', { name: 'Usage metrics' })).toBeInTheDocument();
  });

  const pressHome = () => act(async () => void fireEvent.click(screen.getByRole('link', { name: t('admin.nav.home') })));

  it('links to the main page from the side menu, at once once the account check has answered', async () => {
    const checkAccount = vi.fn();
    await renderAdmin(adminSession(), '/admin/users', { isLoggedIn: true, checkAccount });
    await pressHome();
    expect(where()).toHaveTextContent(/^\/$/);
    expect(checkAccount).not.toHaveBeenCalled();
  });

  it('checks a staff account\'s family once the frame is open, unless an app open has (ADM-LCK2)', async () => {
    const checkAccount = vi.fn(async () => ({ kind: 'unregistered' as const }));
    await renderAdmin(adminSession(), '/admin/mfa', { checkAccount });
    expect(checkAccount).toHaveBeenCalledOnce();
  });

  it('runs no family check for a visitor, a parent, or an account already checked', async () => {
    for (const [session, auth] of [
      [null, {}],
      [adminSession({ role: null }), {}],
      [adminSession(), { needsRegistration: true }],
    ] as const) {
      const checkAccount = vi.fn();
      await renderAdmin(session, '/admin/users', { ...auth, checkAccount });
      expect(checkAccount).not.toHaveBeenCalled();
    }
  });

  it('runs the check again from the link when it failed, e.g. the server was asleep', async () => {
    const checkAccount = vi.fn()
      .mockResolvedValueOnce({ kind: 'failed', error: 'E01' })
      .mockResolvedValueOnce({ kind: 'registered', userId: 's-1' });
    await renderAdmin(adminSession(), '/admin/users', { checkAccount });
    await pressHome();
    expect(checkAccount).toHaveBeenCalledTimes(2);
    expect(where()).toHaveTextContent(/^\/$/);
  });

  it('shows a failed check with a retry and stays, instead of opening Landing', async () => {
    const checkAccount = vi.fn()
      .mockResolvedValueOnce({ kind: 'failed', error: 'E01' })
      .mockResolvedValueOnce({ kind: 'failed', error: 'E01' })
      .mockResolvedValueOnce({ kind: 'unregistered' });
    await renderAdmin(adminSession(), '/admin/users', { checkAccount });
    await pressHome();
    expect(await screen.findByText(t('register.errors.E01'))).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'users page' })).toBeInTheDocument();
    await act(async () => void fireEvent.click(await screen.findByRole('button', { name: t('register.retry') })));
    expect(checkAccount).toHaveBeenCalledTimes(3);
    expect(where()).toHaveTextContent(/^\/$/);
  });

  it('signs out from the side menu', async () => {
    await renderAdmin(adminSession());
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: t('admin.signOut') })));
    expect(mocks.logOutAndReload).toHaveBeenCalledExactlyOnceWith('/login');
  });

  it('opens 37 when a call says the code is missing or old', async () => {
    const router = await renderAdmin(adminSession());
    await pressFail({ kind: 'mfa' });
    expect(router.state.location.pathname + router.state.location.search).toBe('/admin/mfa?next=%2Fadmin%2Fusers');
  });

  it('shows the not-found page when the backend says the caller is not an admin', async () => {
    await renderAdmin(adminSession());
    await pressFail({ kind: 'not_admin' });
    expect(screen.getByRole('heading', { name: t('components.notFound.title') })).toBeInTheDocument();
  });

  it('toasts E-97 and goes back to the users list', async () => {
    const router = await renderAdmin(adminSession(), '/admin/users?q=dana');
    await pressFail({ kind: 'error', id: 'ADM_E97', status: 404 });
    expect(await screen.findByText(t('admin.errors.E97'))).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });

  it('offers a retry for E-99 but not for E-98', async () => {
    await renderAdmin(adminSession());
    await pressFail({ kind: 'error', id: 'ADM_E98', status: 403 });
    expect(await screen.findByText(t('admin.errors.E98'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('register.retry') })).not.toBeInTheDocument();
    await pressFail({ kind: 'error', id: 'ADM_E99', status: 500 });
    await act(async () => void fireEvent.click(await screen.findByRole('button', { name: t('register.retry') })));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('turns the API buttons off for a minute after E-03', async () => {
    await renderAdmin(adminSession());
    await pressFail({ kind: 'error', id: 'E03', status: 429 });
    expect(screen.getByTestId('can-call')).toHaveTextContent('false');
  });

  it('ends a lost session on this device and opens Login', async () => {
    await renderAdmin(adminSession());
    await act(async () => void window.dispatchEvent(new Event('auth_error')));
    expect(mocks.signOutOnDevice).toHaveBeenCalledWith({ forgetAccount: true, lost: true });
    expect(where()).toHaveTextContent('/login?next=%2Fadmin%2Fusers');
  });

  it('signs out after 30 minutes with no input, and not before', async () => {
    vi.useFakeTimers();
    await renderAdmin(adminSession());
    await act(async () => void vi.advanceTimersByTime(ADMIN_IDLE_MS - 60_000));
    fireEvent.keyDown(window, { key: 'a' });
    await act(async () => void vi.advanceTimersByTime(ADMIN_IDLE_MS - 60_000));
    expect(mocks.logOutAndReload).not.toHaveBeenCalled();
    await act(async () => void vi.advanceTimersByTime(90_000));
    expect(mocks.logOutAndReload).toHaveBeenCalledExactlyOnceWith('/login?next=%2Fadmin%2Fusers');
  });

  it('opened again after 30 minutes away, signs out at once and shows nothing', async () => {
    deviceStore.setAdminLastInput(Date.now() - ADMIN_IDLE_MS - 60_000);
    await renderAdmin(adminSession({ passwordMinutesAgo: 600 }));
    expect(screen.queryByText('users page')).not.toBeInTheDocument();
    expect(mocks.logOutAndReload).toHaveBeenCalledExactlyOnceWith('/login?next=%2Fadmin%2Fusers');
  });

  it('opened again within 30 minutes, keeps the session and starts the clock again', async () => {
    const before = Date.now() - ADMIN_IDLE_MS + 5 * 60_000;
    deviceStore.setAdminLastInput(before);
    await renderAdmin(adminSession({ passwordMinutesAgo: 600 }));
    expect(screen.getByText('users page')).toBeInTheDocument();
    expect(mocks.logOutAndReload).not.toHaveBeenCalled();
    expect(deviceStore.getAdminLastInput()).toBeGreaterThan(before);
  });
});
