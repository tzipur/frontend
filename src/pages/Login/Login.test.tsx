import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import LoginPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { pingServer } from '../../api/api';
import type * as SignInFlow from './lib/signInFlow';
import { supabase } from '../../lib/supabase';
import { adminSession } from '../../test/adminSession';
import { ADMIN_IDLE_MS } from '../../lib/admin';
import { deviceStore } from '../../lib/deviceStore';

const flow = vi.hoisted(() => ({
  signIn: vi.fn<typeof SignInFlow.signIn>(),
  finishSignIn: vi.fn<typeof SignInFlow.finishSignIn>(),
}));
vi.mock('./lib/signInFlow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/signInFlow')>()),
  ...flow,
}));

const EMAIL = 'dana@example.com';

const emailInput = () => screen.getByLabelText(t('signin.login.email'));
const passwordInput = () => screen.getByLabelText(t('signin.login.password'));
const submit = () => screen.getByRole('button', { name: t('signin.login.submit') });
const location = () => screen.getByTestId('location');

async function renderLogin(options: Parameters<typeof renderPage>[1] = {}) {
  const view = renderPage(<LoginPage />, { path: '/login', withToaster: true, ...options });
  await act(async () => {});
  return view;
}

async function logIn(email = EMAIL, password = 'Bird!Tree7Lamp') {
  fireEvent.change(emailInput(), { target: { value: email } });
  fireEvent.change(passwordInput(), { target: { value: password } });
  await act(async () => void fireEvent.click(submit()));
}

describe('Login (02)', () => {
  beforeEach(() => {
    flow.signIn.mockReset().mockResolvedValue(null);
    flow.finishSignIn.mockReset().mockResolvedValue({ kind: 'registered', movedStoryId: null, moveError: null });
  });

  it('asks for an email and a password, with the forgot-password and register links', async () => {
    await renderLogin();
    expect(screen.getByRole('heading', { name: t('signin.login.title') })).toBeInTheDocument();
    expect(emailInput()).toHaveAttribute('autocomplete', 'username');
    expect(passwordInput()).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByRole('link', { name: t('signin.login.forgot') })).toHaveAttribute('href', '/reset-password');
    expect(screen.getByRole('link', { name: t('signin.login.register') })).toHaveAttribute('href', '/register');
    expect(screen.getByText(t('signin.turnstile'))).toBeInTheDocument();
  });

  it('pings the backend when it opens, so signing in finds it awake', async () => {
    vi.mocked(pingServer).mockClear();
    await renderLogin();
    expect(pingServer).toHaveBeenCalled();
  });

  it('fills the email passed from another screen', async () => {
    await renderLogin({ state: { email: EMAIL } });
    expect(emailInput()).toHaveValue(EMAIL);
  });

  it('passes the typed email on to Forgot password', async () => {
    await renderLogin();
    fireEvent.change(emailInput(), { target: { value: EMAIL } });
    fireEvent.click(screen.getByRole('link', { name: t('signin.login.forgot') }));
    expect(location()).toHaveTextContent('/reset-password');
    expect(location().dataset.state).toBe(JSON.stringify({ email: EMAIL }));
  });

  it('checks both fields before calling anything (E-11, E-12)', async () => {
    await renderLogin();
    await act(async () => void fireEvent.click(submit()));
    expect(screen.getByText(t('signin.errors.E11'))).toBeInTheDocument();
    expect(screen.getByText(t('signin.errors.E12'))).toBeInTheDocument();
    expect(emailInput()).toHaveFocus();
    expect(flow.signIn).not.toHaveBeenCalled();
  });

  it('sends the normalized email', async () => {
    await renderLogin();
    await logIn('  Dana@Example.COM ');
    expect(flow.signIn).toHaveBeenCalledWith(EMAIL, 'Bird!Tree7Lamp', expect.any(Function));
  });

  it('shows E-10 above the button and clears the password when refused', async () => {
    flow.signIn.mockResolvedValue('SIGN_E10');
    await renderLogin();
    await logIn();
    expect(screen.getByRole('alert')).toHaveTextContent(t('signin.errors.E10'));
    expect(passwordInput()).toHaveValue('');
    expect(passwordInput()).toHaveFocus();
    expect(emailInput()).toHaveValue(EMAIL);
    expect(flow.finishSignIn).not.toHaveBeenCalled();
  });

  it('opens the main page with a toast for a registered parent', async () => {
    await renderLogin();
    await logIn();
    expect(location()).toHaveTextContent(/^\/$/);
    expect(await screen.findByText(t('signin.toast.login'))).toBeInTheDocument();
  });

  it('says when the guest story moved to the library', async () => {
    flow.finishSignIn.mockResolvedValue({ kind: 'registered', movedStoryId: 's-1', moveError: null });
    await renderLogin();
    await logIn();
    expect(await screen.findByText(t('register.storySaved'))).toBeInTheDocument();
  });

  it('reports a story that could not move (E-40)', async () => {
    flow.finishSignIn.mockResolvedValue({ kind: 'registered', movedStoryId: null, moveError: 'SIGN_E40' });
    await renderLogin();
    await logIn();
    expect(await screen.findByText(t('signin.errors.E40'))).toBeInTheDocument();
  });

  it('sends an account that never finished registering to registration', async () => {
    flow.finishSignIn.mockResolvedValue({ kind: 'unregistered' });
    await renderLogin();
    await logIn();
    expect(location()).toHaveTextContent('/register');
  });

  it('stays with a retry when the account check fails', async () => {
    flow.finishSignIn.mockResolvedValueOnce({ kind: 'failed', error: 'E02' });
    await renderLogin();
    await logIn();
    expect(await screen.findByText(t('register.errors.E02'))).toBeInTheDocument();
    expect(submit()).toBeEnabled();

    await act(async () => void fireEvent.click(screen.getByRole('button', { name: t('register.retry') })));
    expect(flow.signIn).toHaveBeenCalledOnce();
    expect(flow.finishSignIn).toHaveBeenCalledTimes(2);
    expect(location()).toHaveTextContent(/^\/$/);
  });

  it('pauses the button after too many attempts (E-03)', async () => {
    flow.signIn.mockResolvedValue('E03');
    await renderLogin();
    await logIn();
    expect(await screen.findByText(t('register.errors.E03'))).toBeInTheDocument();
    expect(submit()).toBeDisabled();
  });

  it('sends a parent who is already signed in to the main page', async () => {
    await renderLogin({ auth: { isLoggedIn: true } });
    expect(location()).toHaveTextContent(/^\/$/);
  });
});

describe('Login for staff (ADM 2.1)', () => {
  beforeEach(() => {
    flow.signIn.mockReset().mockResolvedValue(null);
    flow.finishSignIn.mockReset();
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: adminSession() }, error: null } as never);
  });

  it('opens the admin page it was sent from, without the parent steps', async () => {
    await renderLogin({ url: '/login?next=%2Fadmin%2Ffaults' });
    await logIn('staff@example.com');
    expect(location()).toHaveTextContent(/^\/admin\/faults$/);
    expect(flow.finishSignIn).not.toHaveBeenCalled();
  });

  it('leaves the family check to the admin pages, so a missing family cannot open Register first (ADM-LCK2)', async () => {
    const checkAccount = vi.fn(async () => ({ kind: 'unregistered' as const }));
    await renderLogin({ url: '/login?next=%2Fadmin%2Fusers', auth: { checkAccount } });
    await logIn('staff@example.com');
    expect(location()).toHaveTextContent(/^\/admin\/users$/);
    expect(checkAccount).not.toHaveBeenCalled();
  });

  it('opens /admin when the way back is not an admin page', async () => {
    await renderLogin({ url: '/login?next=%2Flibrary' });
    await logIn('staff@example.com');
    expect(location()).toHaveTextContent(/^\/admin$/);
  });

  it('sends staff who are already signed in straight back', async () => {
    await renderLogin({ url: '/login?next=%2Fadmin%2Fusers', auth: { session: adminSession() } });
    expect(location()).toHaveTextContent(/^\/admin\/users$/);
  });

  it('asks again when the staff account was left 30 minutes (ADM 2.3)', async () => {
    deviceStore.setAdminLastInput(Date.now() - ADMIN_IDLE_MS - 60_000);
    await renderLogin({ url: '/login', auth: { session: adminSession({ passwordMinutesAgo: 600 }) } });
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
    expect(emailInput()).toBeInTheDocument();
  });
});
