import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AxiosError, type AxiosResponse } from 'axios';
import { supabase } from '../test/supabaseMock';
import { deviceStore } from '../lib/deviceStore';
import { AuthProvider, useAuth } from './AuthContext';

const requests = vi.hoisted(() => ({ getMe: vi.fn() }));
vi.mock('../api/registration', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/registration')>()),
  registrationRequests: requests,
}));

const auth = supabase.auth;
const ok = (data: unknown) => ({ data, error: null });
const httpError = (status?: number) =>
  new AxiosError('failed', 'ERR', undefined, null, status ? ({ status } as AxiosResponse) : undefined);
const withSession = (user: Record<string, unknown>) =>
  auth.getSession.mockResolvedValue(ok({ session: { access_token: 'jwt', user } }));
const parentSession = () => withSession({ id: 'u-1', is_anonymous: false, email: 'dana@example.com' });

function Probe() {
  const { isLoggedIn, needsRegistration } = useAuth();
  return <p data-testid="auth">{JSON.stringify({ isLoggedIn, needsRegistration })}</p>;
}

async function openApp() {
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  return JSON.parse((await screen.findByTestId('auth')).textContent!) as {
    isLoggedIn: boolean;
    needsRegistration: boolean;
  };
}

describe('AuthProvider: app open (SIGN 2.1)', () => {
  beforeEach(() => {
    requests.getMe.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('leaves a visitor with no session without one: guest sign-in waits for the first story (REG-LCK3)', async () => {
    const state = await openApp();
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
    expect(requests.getMe).not.toHaveBeenCalled();
    expect(state).toEqual({ isLoggedIn: false, needsRegistration: false });
  });

  it('keeps a guest session as it is', async () => {
    withSession({ id: 'g-1', is_anonymous: true });
    const state = await openApp();
    expect(requests.getMe).not.toHaveBeenCalled();
    expect(state.isLoggedIn).toBe(false);
  });

  it('signs a registered parent in and skips the welcome slides', async () => {
    parentSession();
    requests.getMe.mockResolvedValue({ user_id: 'u-1', is_registered: true, type: 'parent' });
    const state = await openApp();
    expect(state).toEqual({ isLoggedIn: true, needsRegistration: false });
    expect(localStorage.getItem('has_seen_onboarding')).toBe('true');
    expect(deviceStore.isKnownUser()).toBe(true);
  });

  it('flags an account that never finished registering (REG 2.3)', async () => {
    parentSession();
    requests.getMe.mockRejectedValue(httpError(404));
    const state = await openApp();
    expect(state).toEqual({ isLoggedIn: false, needsRegistration: true });
  });

  it('checks a staff account like a parent\'s: it may have a family (ADM-LCK2)', async () => {
    withSession({ id: 's-1', is_anonymous: false, email: 'staff@example.com', app_metadata: { role: 'admin' } });
    requests.getMe.mockResolvedValue({ user_id: 's-1', is_registered: true, type: 'parent' });
    expect(await openApp()).toEqual({ isLoggedIn: true, needsRegistration: false });
  });

  it('opens the saved account when the check fails', async () => {
    parentSession();
    localStorage.setItem('user_id', 'u-1');
    requests.getMe.mockRejectedValue(httpError(500));
    const state = await openApp();
    expect(state).toEqual({ isLoggedIn: true, needsRegistration: false });
  });

  it('signs out a session the backend no longer accepts (E-05)', async () => {
    parentSession();
    localStorage.setItem('user_id', 'u-1');
    requests.getMe.mockRejectedValue(httpError(401));
    const state = await openApp();
    expect(state.isLoggedIn).toBe(false);
    expect(localStorage.getItem('user_id')).toBeNull();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});
