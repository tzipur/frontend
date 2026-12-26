import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosResponse } from 'axios';
import { AuthApiError, AuthRetryableFetchError, AuthWeakPasswordError } from '@supabase/supabase-js';
import { createRecoveryClient, recovery, supabase } from '../../../test/supabaseMock';
import { TimeoutError } from '../../../lib/requestTimeout';
import { deviceStore } from '../../../lib/deviceStore';
import { guestToken } from '../../../lib/guestToken';
import { recoverySession } from '../../../lib/recoverySession';
import {
  adoptRecoverySession,
  finishSignIn,
  moveHeldGuestStory,
  sendRecoveryCode,
  setNewPassword,
  signIn,
  signOutOthers,
  verifyRecoveryCode,
} from './signInFlow';

const requests = vi.hoisted(() => ({ getMe: vi.fn(), moveGuestStory: vi.fn() }));
vi.mock('../../../api/registration', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/registration')>()),
  registrationRequests: requests,
}));

const auth = supabase.auth;
const EMAIL = 'dana@example.com';
const GUEST_JWT = 'guest-access-token';

const ok = (data: unknown = {}) => ({ data, error: null });
const failed = (error: unknown) => ({ data: {}, error });
const api = (status: number, code?: string) => new AuthApiError('failed', status, code);
const httpError = (status?: number) =>
  new AxiosError('failed', 'ERR', undefined, null, status ? ({ status } as AxiosResponse) : undefined);

/** This device holds a guest session that is good for another hour. */
const asGuest = () =>
  auth.getSession.mockResolvedValue(
    ok({
      session: {
        access_token: GUEST_JWT,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'g-1', is_anonymous: true },
      },
    }),
  );

const getToken = vi.fn<() => Promise<string | undefined>>();

beforeEach(() => {
  guestToken.drop();
  getToken.mockReset().mockResolvedValue('captcha-token');
  requests.getMe.mockReset();
  requests.moveGuestStory.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('signIn (SIGN 4.1)', () => {
  it('signs in with the CAPTCHA token and marks the device as known', async () => {
    await expect(signIn(EMAIL, 'pw', getToken)).resolves.toBeNull();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: EMAIL,
      password: 'pw',
      options: { captchaToken: 'captcha-token' },
    });
    expect(deviceStore.isKnownUser()).toBe(true);
  });

  it.each([
    ['wrong password', api(400, 'invalid_credentials')],
    ['unconfirmed email', api(400, 'email_not_confirmed')],
    ['banned user', api(400, 'user_banned')],
    ['a 400 with no code', api(400)],
  ])('answers E-10 for %s, whatever the reason (SIGN-LCK2)', async (_name, error) => {
    auth.signInWithPassword.mockResolvedValue(failed(error));
    await expect(signIn(EMAIL, 'pw', getToken)).resolves.toBe('SIGN_E10');
    expect(deviceStore.isKnownUser()).toBe(false);
  });

  it.each([
    ['no connection', new AuthRetryableFetchError('Failed to fetch', 0), 'E00'],
    ['a timeout', new TimeoutError(), 'E01'],
    ['too many requests', api(429, 'over_request_rate_limit'), 'E03'],
    ['a server error', api(500), 'E02'],
  ])('maps %s to its own error', async (_name, error, expected) => {
    auth.signInWithPassword.mockResolvedValue(failed(error));
    await expect(signIn(EMAIL, 'pw', getToken)).resolves.toBe(expected);
  });

  it('copies the guest token before signing in and keeps it only in memory', async () => {
    asGuest();
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    auth.signInWithPassword.mockImplementation(() => {
      // Signing in replaces the guest session, so the copy must exist already.
      expect(guestToken.peek()).toBe(GUEST_JWT);
      return Promise.resolve(ok({ session: null, user: null }));
    });

    await signIn(EMAIL, 'pw', getToken);

    expect(guestToken.peek()).toBe(GUEST_JWT);
    for (const [key, value] of setItem.mock.calls) {
      expect(key).not.toContain(GUEST_JWT);
      expect(value).not.toContain(GUEST_JWT);
    }
  });

  it('drops the guest token when signing in fails', async () => {
    asGuest();
    auth.signInWithPassword.mockResolvedValue(failed(api(400, 'invalid_credentials')));
    await signIn(EMAIL, 'pw', getToken);
    expect(guestToken.peek()).toBeNull();
  });

  it('holds nothing for a device without a guest session', async () => {
    auth.getSession.mockResolvedValue(ok({ session: { access_token: 'x', user: { is_anonymous: false } } }));
    await signIn(EMAIL, 'pw', getToken);
    expect(guestToken.peek()).toBeNull();
  });
});

describe('sendRecoveryCode (SIGN 4.2)', () => {
  it('asks Supabase for a recovery code with the CAPTCHA token', async () => {
    await expect(sendRecoveryCode(EMAIL, getToken)).resolves.toBeNull();
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith(EMAIL, { captchaToken: 'captcha-token' });
  });

  it('reports the per-address limit apart, so 04a can move on (SEC-33)', async () => {
    auth.resetPasswordForEmail.mockResolvedValue(failed(api(429, 'over_email_send_rate_limit')));
    await expect(sendRecoveryCode(EMAIL, getToken)).resolves.toBe('rate_limited');
  });

  it.each(['validation_failed', 'email_address_invalid'])('answers E-11 for %s', async (code) => {
    auth.resetPasswordForEmail.mockResolvedValue(failed(api(400, code)));
    await expect(sendRecoveryCode(EMAIL, getToken)).resolves.toBe('SIGN_E11');
  });

  it('answers E-03 for the general request limit', async () => {
    auth.resetPasswordForEmail.mockResolvedValue(failed(api(429, 'over_request_rate_limit')));
    await expect(sendRecoveryCode(EMAIL, getToken)).resolves.toBe('E03');
  });
});

describe('verifyRecoveryCode (SIGN 4.3)', () => {
  it('checks the code as a recovery code and marks the device as known', async () => {
    await expect(verifyRecoveryCode(EMAIL, '123456')).resolves.toBeNull();
    expect(recovery.auth.verifyOtp).toHaveBeenCalledWith({ email: EMAIL, token: '123456', type: 'recovery' });
    expect(deviceStore.isKnownUser()).toBe(true);
  });

  it('holds the session apart and leaves the device\'s own as it is', async () => {
    asGuest();
    await verifyRecoveryCode(EMAIL, '123456');
    expect(recoverySession.current()).toBe(recovery);
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(auth.setSession).not.toHaveBeenCalled();
    expect(guestToken.peek()).toBeNull();
  });

  it('checks a second code on the same held client', async () => {
    recovery.auth.verifyOtp.mockResolvedValueOnce(failed(api(403, 'otp_expired')));
    await verifyRecoveryCode(EMAIL, '111111');
    await verifyRecoveryCode(EMAIL, '123456');
    expect(createRecoveryClient).toHaveBeenCalledOnce();
  });

  it('answers E-20 for a wrong or expired code', async () => {
    recovery.auth.verifyOtp.mockResolvedValue(failed(api(403, 'otp_expired')));
    await expect(verifyRecoveryCode(EMAIL, '123456')).resolves.toBe('E20');
  });

  it('after a lost answer, counts the code as used when the held session is this address', async () => {
    recovery.auth.verifyOtp.mockResolvedValue(failed(api(403, 'otp_expired')));
    recovery.auth.getSession.mockResolvedValue(ok({ session: { user: { is_anonymous: false, email: 'Dana@Example.com' } } }));
    await expect(verifyRecoveryCode(EMAIL, '123456', { afterLostResponse: true })).resolves.toBeNull();
  });

  it.each([
    ['no connection', new AuthRetryableFetchError('Failed to fetch', 0), 'E00'],
    ['a timeout', new TimeoutError(), 'E01'],
    ['too many tries', api(429), 'E03'],
    ['a lost session', api(401, 'bad_jwt'), 'E05'],
  ])('maps %s', async (_name, error, expected) => {
    recovery.auth.verifyOtp.mockResolvedValue(failed(error));
    await expect(verifyRecoveryCode(EMAIL, '123456')).resolves.toBe(expected);
  });
});

describe('setNewPassword (SIGN 4.4)', () => {
  beforeEach(() => {
    recoverySession.client();
  });

  it('saves the password with the held session', async () => {
    await expect(setNewPassword('Bird!Tree7Lamp')).resolves.toBeNull();
    expect(recovery.auth.updateUser).toHaveBeenCalledWith({ password: 'Bird!Tree7Lamp' });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('answers E-05 when no code\'s session is held', async () => {
    recoverySession.release();
    await expect(setNewPassword('Bird!Tree7Lamp')).resolves.toBe('E05');
  });

  it.each([
    ['the same password again', api(422, 'same_password'), 'SIGN_E32'],
    ['a leaked password', new AuthWeakPasswordError('weak', 422, ['pwned']), 'E31'],
    ['a missing character class', new AuthWeakPasswordError('weak', 422, ['characters']), 'E33'],
    ['a too short password', new AuthWeakPasswordError('weak', 422, ['length']), 'E30'],
    ['a lost session', api(401), 'E05'],
  ])('maps %s', async (_name, error, expected) => {
    recovery.auth.updateUser.mockResolvedValue(failed(error));
    await expect(setNewPassword('Bird!Tree7Lamp')).resolves.toBe(expected);
  });
});

describe('adoptRecoverySession (after SIGN 4.4)', () => {
  const RECOVERED = { access_token: 'parent-access', refresh_token: 'parent-refresh', user: { id: 'p-1' } };

  beforeEach(() => {
    recoverySession.client();
    recovery.auth.getSession.mockResolvedValue(ok({ session: RECOVERED }));
  });

  it('copies the guest token, then makes the held session the device\'s', async () => {
    asGuest();
    auth.setSession.mockImplementation(async () => {
      expect(guestToken.peek()).toBe(GUEST_JWT);
      return ok({ session: RECOVERED, user: RECOVERED.user });
    });
    await expect(adoptRecoverySession()).resolves.toBeNull();
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'parent-access', refresh_token: 'parent-refresh' });
    expect(recoverySession.current()).toBeNull();
    // Handed over, not ended: the device uses this session now.
    expect(recovery.auth.signOut).not.toHaveBeenCalled();
    expect(recovery.auth.stopAutoRefresh).toHaveBeenCalled();
  });

  it('does nothing once handed over, so a retry is safe', async () => {
    recoverySession.release();
    await expect(adoptRecoverySession()).resolves.toBeNull();
    expect(auth.setSession).not.toHaveBeenCalled();
  });

  it('answers E-05 when the held client has no session', async () => {
    recovery.auth.getSession.mockResolvedValue(ok({ session: null }));
    await expect(adoptRecoverySession()).resolves.toBe('E05');
    expect(auth.setSession).not.toHaveBeenCalled();
  });

  it('only releases the client when the device holds the session already', async () => {
    auth.getSession.mockResolvedValue(ok({ session: RECOVERED }));
    await expect(adoptRecoverySession()).resolves.toBeNull();
    expect(auth.setSession).not.toHaveBeenCalled();
    expect(recoverySession.current()).toBeNull();
  });

  it('keeps the session held and drops the guest token when the hand-over is refused', async () => {
    asGuest();
    auth.setSession.mockResolvedValue(failed(api(403, 'bad_jwt')));
    await expect(adoptRecoverySession()).resolves.toBe('E05');
    expect(recoverySession.current()).toBe(recovery);
    expect(guestToken.peek()).toBeNull();
  });

  it('keeps the guest token after a timeout, since the hand-over may still land', async () => {
    asGuest();
    auth.setSession.mockRejectedValue(new TimeoutError());
    await expect(adoptRecoverySession()).resolves.toBe('E01');
    expect(guestToken.peek()).toBe(GUEST_JWT);
  });

  it.each([
    ['no connection', new AuthRetryableFetchError('Failed to fetch', 0), 'E00'],
    ['a used refresh token', api(400, 'refresh_token_already_used'), 'E05'],
    ['a missing refresh token', api(400, 'refresh_token_not_found'), 'E05'],
    ['anything else', api(500), 'E02'],
  ])('maps %s', async (_name, error, expected) => {
    auth.setSession.mockResolvedValue(failed(error));
    await expect(adoptRecoverySession()).resolves.toBe(expected);
  });

  it('maps a refused refresh of the held session to E-05', async () => {
    recovery.auth.getSession.mockResolvedValue(failed(api(400, 'refresh_token_not_found')));
    await expect(adoptRecoverySession()).resolves.toBe('E05');
  });
});

describe('signOutOthers (SIGN 4.5)', () => {
  it('ends the other sessions', async () => {
    await expect(signOutOthers()).resolves.toBe(true);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'others' });
  });

  it('refreshes once after a 401 and tries again', async () => {
    auth.signOut.mockResolvedValueOnce({ error: api(401) });
    auth.refreshSession.mockResolvedValue(ok({ session: { access_token: 'new' } }));
    await expect(signOutOthers()).resolves.toBe(true);
    expect(auth.signOut).toHaveBeenCalledTimes(2);
  });

  it('fails on any other error (E-33)', async () => {
    auth.signOut.mockResolvedValue({ error: api(500) });
    await expect(signOutOthers()).resolves.toBe(false);
  });

  it('fails when the call throws', async () => {
    auth.signOut.mockRejectedValue(new TimeoutError());
    await expect(signOutOthers()).resolves.toBe(false);
  });
});

describe('moveHeldGuestStory (SIGN 4.6)', () => {
  async function holdToken() {
    asGuest();
    await guestToken.copy();
  }

  it('does nothing without a held token', async () => {
    await expect(moveHeldGuestStory()).resolves.toEqual({ movedStoryId: null, error: null });
    expect(requests.moveGuestStory).not.toHaveBeenCalled();
  });

  it('moves the story and drops the token', async () => {
    await holdToken();
    requests.moveGuestStory.mockResolvedValue('s-9');
    await expect(moveHeldGuestStory()).resolves.toEqual({ movedStoryId: 's-9', error: null });
    expect(requests.moveGuestStory).toHaveBeenCalledWith(GUEST_JWT);
    expect(guestToken.peek()).toBeNull();
  });

  it('keeps the token while registration is unfinished (409)', async () => {
    await holdToken();
    requests.moveGuestStory.mockRejectedValue(httpError(409));
    await expect(moveHeldGuestStory()).resolves.toEqual({ movedStoryId: null, error: null });
    expect(guestToken.peek()).toBe(GUEST_JWT);
  });

  it.each([
    ['a server error', 500],
    ['no answer', undefined],
  ])('keeps the token for a retry after %s (E-40)', async (_name, status) => {
    await holdToken();
    requests.moveGuestStory.mockRejectedValue(httpError(status));
    await expect(moveHeldGuestStory()).resolves.toEqual({ movedStoryId: null, error: 'SIGN_E40' });
    expect(guestToken.peek()).toBe(GUEST_JWT);
  });

  it('drops the token when the backend refuses it (E-41)', async () => {
    await holdToken();
    requests.moveGuestStory.mockRejectedValue(httpError(400));
    await expect(moveHeldGuestStory()).resolves.toEqual({ movedStoryId: null, error: 'SIGN_E41' });
    expect(guestToken.peek()).toBeNull();
  });

  it('refreshes once after a 401', async () => {
    await holdToken();
    auth.refreshSession.mockResolvedValue(ok({ session: { access_token: 'new' } }));
    requests.moveGuestStory.mockRejectedValueOnce(httpError(401)).mockResolvedValueOnce('s-9');
    await expect(moveHeldGuestStory()).resolves.toEqual({ movedStoryId: 's-9', error: null });
  });
});

describe('finishSignIn (SIGN 2.2)', () => {
  it('signs in a registered parent and moves the guest story', async () => {
    asGuest();
    await guestToken.copy();
    requests.getMe.mockResolvedValue({ user_id: 'u-1', is_registered: true, type: 'parent' });
    requests.moveGuestStory.mockResolvedValue('s-9');

    await expect(finishSignIn()).resolves.toEqual({ kind: 'registered', movedStoryId: 's-9', moveError: null });
    expect(sessionStorage.getItem('active_user_id')).toBe('u-1');
    expect(localStorage.getItem('user_id')).toBe('u-1');
  });

  it('sends an unregistered account to registration without signing in', async () => {
    requests.getMe.mockRejectedValue(httpError(404));
    await expect(finishSignIn()).resolves.toEqual({ kind: 'unregistered' });
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
  });

  it('reports a failed check', async () => {
    requests.getMe.mockRejectedValue(httpError(500));
    await expect(finishSignIn()).resolves.toEqual({ kind: 'failed', error: 'E02' });
    expect(sessionStorage.getItem('active_user_id')).toBeNull();
  });
});
