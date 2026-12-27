import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosResponse } from 'axios';
import { supabase } from '../test/supabaseMock';
import { deviceStore } from './deviceStore';
import { fetchMe, markSignedIn, signOutOnDevice } from './account';

const requests = vi.hoisted(() => ({ getMe: vi.fn() }));
vi.mock('../api/registration', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/registration')>()),
  registrationRequests: requests,
}));

const auth = supabase.auth;
const ok = (data: unknown = {}) => ({ data, error: null });
const httpError = (status?: number, code?: string) => {
  const error = new AxiosError('failed', code ?? 'ERR', undefined, null, status ? ({ status } as AxiosResponse) : undefined);
  return error;
};

beforeEach(() => {
  requests.getMe.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('markSignedIn', () => {
  it('stores the parent, leaves guest mode and skips the welcome slides', () => {
    sessionStorage.setItem('guest_mode', 'true');
    sessionStorage.setItem('guest_user_id', 'g-1');
    const changed = vi.fn();
    window.addEventListener('auth_changed', changed);
    markSignedIn('u-1');
    window.removeEventListener('auth_changed', changed);

    expect(localStorage.getItem('user_id')).toBe('u-1');
    expect(sessionStorage.getItem('active_user_id')).toBe('u-1');
    expect(sessionStorage.getItem('guest_mode')).toBeNull();
    expect(sessionStorage.getItem('guest_user_id')).toBeNull();
    expect(deviceStore.isKnownUser()).toBe(true);
    expect(localStorage.getItem('has_seen_onboarding')).toBe('true');
    expect(changed).toHaveBeenCalled();
  });
});

describe('fetchMe (REG 2.3)', () => {
  it('knows a registered parent', async () => {
    requests.getMe.mockResolvedValue({ user_id: 'u-1', is_registered: true, type: 'parent' });
    await expect(fetchMe()).resolves.toEqual({ kind: 'registered', userId: 'u-1' });
  });

  it.each([
    ['no account row (404)', () => requests.getMe.mockRejectedValue(httpError(404))],
    ['an unfinished account', () => requests.getMe.mockResolvedValue({ user_id: 'u-1', is_registered: false, type: null })],
  ])('treats %s as unregistered', async (_name, arrange) => {
    arrange();
    await expect(fetchMe()).resolves.toEqual({ kind: 'unregistered' });
  });

  it('refreshes once after a 401, then asks again', async () => {
    auth.refreshSession.mockResolvedValue(ok({ session: { access_token: 'new' } }));
    requests.getMe
      .mockRejectedValueOnce(httpError(401))
      .mockResolvedValueOnce({ user_id: 'u-1', is_registered: true, type: 'parent' });
    await expect(fetchMe()).resolves.toEqual({ kind: 'registered', userId: 'u-1' });
  });

  it('calls a second 401 a lost session (E-05)', async () => {
    auth.refreshSession.mockResolvedValue(ok({ session: { access_token: 'new' } }));
    requests.getMe.mockRejectedValue(httpError(401));
    await expect(fetchMe()).resolves.toEqual({ kind: 'failed', error: 'E05' });
    expect(requests.getMe).toHaveBeenCalledTimes(2);
  });

  it.each([
    [429, undefined, 'E03'],
    [500, undefined, 'E02'],
    [undefined, 'ECONNABORTED', 'E01'],
    [undefined, 'ERR_NETWORK', 'E00'],
  ])('maps status %s / %s to %s', async (status, code, expected) => {
    requests.getMe.mockRejectedValue(httpError(status, code));
    await expect(fetchMe()).resolves.toEqual({ kind: 'failed', error: expected });
  });
});

describe('signOutOnDevice', () => {
  beforeEach(() => {
    localStorage.setItem('user_id', 'u-1');
    sessionStorage.setItem('active_user_id', 'u-1');
    sessionStorage.setItem('guest_mode', 'true');
    deviceStore.setKnownUser();
  });

  it('keeps the saved id unless asked, and the known flag', async () => {
    await signOutOnDevice();
    expect(localStorage.getItem('user_id')).toBe('u-1');
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
    expect(sessionStorage.getItem('guest_mode')).toBeNull();
    expect(deviceStore.isKnownUser()).toBe(true);
  });

  it('forgets the saved id when asked', async () => {
    await signOutOnDevice({ forgetAccount: true });
    expect(localStorage.getItem('user_id')).toBeNull();
  });

  it('signs an email session out, and leaves the next guest session for later (REG-LCK3)', async () => {
    auth.getSession.mockResolvedValue(ok({ session: { user: { is_anonymous: false } } }));
    await signOutOnDevice();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });

  it('keeps a guest session, where an account from the nickname-and-PIN days may live', async () => {
    auth.getSession.mockResolvedValue(ok({ session: { user: { is_anonymous: true } } }));
    await signOutOnDevice();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('ends even a guest session once it is lost', async () => {
    auth.getSession.mockResolvedValue(ok({ session: { user: { is_anonymous: true } } }));
    await signOutOnDevice({ lost: true });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('still clears the device when Supabase cannot be reached', async () => {
    auth.getSession.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(signOutOnDevice()).resolves.toBeUndefined();
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
  });
});
