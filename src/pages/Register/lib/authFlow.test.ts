import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { AxiosError, type AxiosResponse } from 'axios';
import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  AuthWeakPasswordError,
} from '@supabase/supabase-js';
import { supabase } from '../../../test/supabaseMock';
import { TimeoutError } from '../../../lib/requestTimeout';
import { CaptchaError } from '../../../lib/turnstile';
import type { FamilyChild, NewChild } from '../../../api/registration';
import { defaultChildRules } from '../../../lib/children';
import {
  ensureSession,
  registerAccount,
  resendCode,
  saveChildren,
  sendCode,
  setPassword,
  startAnonymousSession,
  verifyCode,
} from './authFlow';

const requests = vi.hoisted(() => ({
  register: vi.fn(),
  noticeExistingAccount: vi.fn<(email: string) => Promise<void>>(),
  addChildren: vi.fn(),
  listChildren: vi.fn(),
}));
vi.mock('../../../api/registration', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/registration')>()),
  registrationRequests: requests,
}));

const auth = supabase.auth;
const EMAIL = 'dana@example.com';
const CONSENT = { terms_version: '2026-10-01', marketing_opt_in: false };

// What Supabase answers.
const ok = (data: unknown = {}) => ({ data, error: null });
const failed = (error: unknown) => ({ data: {}, error });
const api = (status: number, code?: string) => new AuthApiError('failed', status, code);
const network = () => new AuthRetryableFetchError('Failed to fetch', 0);
const withSession = () => auth.getSession.mockResolvedValue(ok({ session: { user: { id: 'u1' } } }));

// What our server answers.
const httpError = (status?: number) =>
  new AxiosError('failed', 'ERR', undefined, null, status ? ({ status } as AxiosResponse) : undefined);

/** One shared table for the failures every Supabase call maps the same way. */
const COMMON_FAILURES: [string, unknown, string][] = [
  ['no connection', network(), 'E00'],
  ['a thrown TypeError', new TypeError('Failed to fetch'), 'E00'],
  ['a timeout', new TimeoutError(), 'E01'],
  ['too many requests', api(429, 'over_request_rate_limit'), 'E03'],
];

const getToken = vi.fn<() => Promise<string | undefined>>();
let warn: MockInstance<typeof console.warn>;

beforeEach(() => {
  getToken.mockReset().mockResolvedValue('captcha-token');
  requests.register.mockReset();
  requests.noticeExistingAccount.mockReset().mockResolvedValue(undefined);
  requests.addChildren.mockReset();
  requests.listChildren.mockReset();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('startAnonymousSession (4.1)', () => {
  it('signs in with a CAPTCHA token', async () => {
    await expect(startAnonymousSession(getToken)).resolves.toBeNull();
    expect(auth.signInAnonymously).toHaveBeenCalledWith({ options: { captchaToken: 'captcha-token' } });
  });

  it('retries once with a fresh token when the CAPTCHA is refused', async () => {
    getToken.mockResolvedValueOnce('first').mockResolvedValueOnce('second');
    auth.signInAnonymously.mockResolvedValueOnce(failed(api(400, 'captcha_failed')));

    await expect(startAnonymousSession(getToken)).resolves.toBeNull();
    expect(auth.signInAnonymously).toHaveBeenLastCalledWith({ options: { captchaToken: 'second' } });
  });

  it('gives E04 when the CAPTCHA is refused twice', async () => {
    auth.signInAnonymously.mockResolvedValue(failed(api(400, 'captcha_failed')));
    await expect(startAnonymousSession(getToken)).resolves.toBe('E04');
    expect(auth.signInAnonymously).toHaveBeenCalledTimes(2);
  });

  it('gives E04 without calling Supabase when no token can be had', async () => {
    getToken.mockRejectedValue(new CaptchaError());
    await expect(startAnonymousSession(getToken)).resolves.toBe('E04');
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });

  it.each(COMMON_FAILURES)('maps %s', async (_, error, expected) => {
    auth.signInAnonymously.mockResolvedValue(failed(error));
    await expect(startAnonymousSession(getToken)).resolves.toBe(expected);
  });

  it('reports anything else as E02 with only the status', async () => {
    auth.signInAnonymously.mockResolvedValue(failed(api(500)));
    await expect(startAnonymousSession(getToken)).resolves.toBe('E02');
    expect(warn).toHaveBeenCalledWith('registration error', { id: 'E02', status: 500 });
  });

  it('gives E01 when Supabase does not answer in 15 seconds', async () => {
    vi.useFakeTimers();
    auth.signInAnonymously.mockReturnValue(new Promise(() => {}));
    const result = startAnonymousSession(getToken);
    await vi.advanceTimersByTimeAsync(15_000);
    await expect(result).resolves.toBe('E01');
  });
});

describe('ensureSession (lazy 4.1, REG-LCK3)', () => {
  it('keeps a session that is already there, without a CAPTCHA', async () => {
    withSession();
    await expect(ensureSession(getToken)).resolves.toBeNull();
    expect(getToken).not.toHaveBeenCalled();
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });

  it('starts an anonymous session with a CAPTCHA token when there is none', async () => {
    await expect(ensureSession(getToken)).resolves.toBeNull();
    expect(auth.signInAnonymously).toHaveBeenCalledWith({ options: { captchaToken: 'captcha-token' } });
  });

  it('passes on a failed sign-in', async () => {
    auth.signInAnonymously.mockResolvedValue(failed(api(400, 'captcha_failed')));
    await expect(ensureSession(getToken)).resolves.toBe('E04');
  });
});

describe('sendCode (4.2)', () => {
  it('attaches the email to the current session', async () => {
    withSession();
    await expect(sendCode(EMAIL, getToken)).resolves.toEqual({ ok: true, emailExists: false });
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
    expect(auth.updateUser).toHaveBeenCalledWith({ email: EMAIL });
  });

  it('starts an anonymous session first when there is none', async () => {
    await expect(sendCode(EMAIL, getToken)).resolves.toEqual({ ok: true, emailExists: false });
    expect(auth.signInAnonymously).toHaveBeenCalledOnce();
    expect(auth.updateUser).toHaveBeenCalledOnce();
  });

  it('stops when the anonymous session cannot start', async () => {
    auth.signInAnonymously.mockResolvedValue(failed(network()));
    await expect(sendCode(EMAIL, getToken)).resolves.toEqual({ ok: false, error: 'E00' });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('treats an address that already has an account as success, without telling (REG-LCK12)', async () => {
    withSession();
    auth.updateUser.mockResolvedValue(failed(api(422, 'email_exists')));
    await expect(sendCode(EMAIL, getToken)).resolves.toEqual({ ok: true, emailExists: true });
  });

  it('asks the server to email the owner of an address that has an account (4.8)', async () => {
    withSession();
    auth.updateUser.mockResolvedValue(failed(api(422, 'email_exists')));
    await sendCode(EMAIL, getToken);
    expect(requests.noticeExistingAccount).toHaveBeenCalledExactlyOnceWith(EMAIL);
  });

  it('does not wait for that email, or care whether it fails', async () => {
    withSession();
    auth.updateUser.mockResolvedValue(failed(api(422, 'email_exists')));
    requests.noticeExistingAccount.mockReturnValueOnce(new Promise(() => {}));
    await expect(sendCode(EMAIL, getToken)).resolves.toEqual({ ok: true, emailExists: true });
    requests.noticeExistingAccount.mockRejectedValueOnce(httpError(500));
    await expect(sendCode(EMAIL, getToken)).resolves.toEqual({ ok: true, emailExists: true });
  });

  it('sends no such email when a code went out', async () => {
    withSession();
    await expect(sendCode(EMAIL, getToken)).resolves.toEqual({ ok: true, emailExists: false });
    expect(requests.noticeExistingAccount).not.toHaveBeenCalled();
  });

  it('gets a new anonymous session once when the session is gone', async () => {
    withSession();
    auth.updateUser.mockResolvedValueOnce(failed(new AuthSessionMissingError()));
    await expect(sendCode(EMAIL, getToken)).resolves.toEqual({ ok: true, emailExists: false });
    expect(auth.signInAnonymously).toHaveBeenCalledOnce();
    expect(auth.updateUser).toHaveBeenCalledTimes(2);
  });

  it('gives E05 when the session is gone again after the retry', async () => {
    withSession();
    auth.updateUser.mockResolvedValue(failed(api(401)));
    await expect(sendCode(EMAIL, getToken)).resolves.toEqual({ ok: false, error: 'E05' });
    expect(auth.updateUser).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['an invalid address', api(400, 'email_address_invalid'), 'E10'],
    ['a failed validation', api(422, 'validation_failed'), 'E10'],
    ['the email send limit', api(429, 'over_email_send_rate_limit'), 'E12'],
    ...COMMON_FAILURES,
    ['an unexpected error', api(500), 'E02'],
    ['something that is not an error', 'weird', 'E02'],
  ])('maps %s', async (_, error, expected) => {
    withSession();
    auth.updateUser.mockResolvedValue(failed(error));
    await expect(sendCode(EMAIL, getToken)).resolves.toEqual({ ok: false, error: expected });
  });

  it('maps a thrown error the same way', async () => {
    withSession();
    auth.updateUser.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(sendCode(EMAIL, getToken)).resolves.toEqual({ ok: false, error: 'E00' });
  });
});

describe('verifyCode (4.3)', () => {
  it('checks the code as an email change', async () => {
    await expect(verifyCode(EMAIL, '123456')).resolves.toBeNull();
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: EMAIL, token: '123456', type: 'email_change' });
  });

  it.each([
    ['an expired code', api(403, 'otp_expired')],
    ['a wrong code', api(403)],
  ])('gives E20 for %s', async (_, error) => {
    auth.verifyOtp.mockResolvedValue(failed(error));
    await expect(verifyCode(EMAIL, '123456')).resolves.toBe('E20');
    expect(auth.refreshSession).not.toHaveBeenCalled();
  });

  it('accepts a refused code after a lost response when the user is verified now', async () => {
    auth.verifyOtp.mockResolvedValue(failed(api(403, 'otp_expired')));
    auth.refreshSession.mockResolvedValue(ok({ session: {}, user: { is_anonymous: false } }));
    await expect(verifyCode(EMAIL, '123456', { afterLostResponse: true })).resolves.toBeNull();
  });

  it.each([
    ['still anonymous', ok({ session: {}, user: { is_anonymous: true } })],
    ['the refresh fails', failed(network())],
  ])('gives E20 after a lost response when the user is %s', async (_, refresh) => {
    auth.verifyOtp.mockResolvedValue(failed(api(403, 'otp_expired')));
    auth.refreshSession.mockResolvedValue(refresh);
    await expect(verifyCode(EMAIL, '123456', { afterLostResponse: true })).resolves.toBe('E20');
  });

  it.each([
    ['401', api(401)],
    ['a bad token', api(403, 'bad_jwt')],
    ['a missing session', new AuthSessionMissingError()],
    ...COMMON_FAILURES,
    ['an unexpected error', api(500), 'E02'],
  ] as [string, unknown, string?][])('maps %s', async (_, error, expected = 'E05') => {
    auth.verifyOtp.mockResolvedValue(failed(error));
    await expect(verifyCode(EMAIL, '123456')).resolves.toBe(expected);
  });
});

describe('resendCode (4.4)', () => {
  it('resends the email-change code with a CAPTCHA token', async () => {
    await expect(resendCode(EMAIL, false, getToken)).resolves.toEqual({ ok: true, emailExists: false });
    expect(auth.resend).toHaveBeenCalledWith({
      type: 'email_change',
      email: EMAIL,
      options: { captchaToken: 'captcha-token' },
    });
  });

  it('retries once with a fresh token when the CAPTCHA is refused', async () => {
    auth.resend.mockResolvedValueOnce(failed(api(400, 'captcha_failed')));
    await expect(resendCode(EMAIL, false, getToken)).resolves.toEqual({ ok: true, emailExists: false });
    expect(getToken).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['asked too soon', api(429, 'over_email_send_rate_limit'), 'E21'],
    ['a refused CAPTCHA', api(400, 'captcha_failed'), 'E04'],
    ...COMMON_FAILURES,
    ['a lost session', api(401), 'E05'],
    ['an unexpected error', api(500), 'E02'],
  ])('maps %s', async (_, error, expected) => {
    auth.resend.mockResolvedValue(failed(error));
    await expect(resendCode(EMAIL, false, getToken)).resolves.toEqual({ ok: false, error: expected });
  });

  describe('after email_exists', () => {
    beforeEach(() => {
      withSession();
    });

    it('calls 4.2 again instead, so it looks like a real resend', async () => {
      auth.updateUser.mockResolvedValue(failed(api(422, 'email_exists')));
      await expect(resendCode(EMAIL, true, getToken)).resolves.toEqual({ ok: true, emailExists: true });
      expect(auth.resend).not.toHaveBeenCalled();
    });

    it('turns the email send limit into E21', async () => {
      auth.updateUser.mockResolvedValue(failed(api(429, 'over_email_send_rate_limit')));
      await expect(resendCode(EMAIL, true, getToken)).resolves.toEqual({ ok: false, error: 'E21' });
    });

    it('passes other errors through', async () => {
      auth.updateUser.mockResolvedValue(failed(network()));
      await expect(resendCode(EMAIL, true, getToken)).resolves.toEqual({ ok: false, error: 'E00' });
    });
  });
});

describe('setPassword (4.5)', () => {
  it('sets the password', async () => {
    await expect(setPassword('secret-password')).resolves.toBeNull();
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'secret-password' });
  });

  it('treats the same password as already set, after a lost response', async () => {
    auth.updateUser.mockResolvedValue(failed(api(422, 'same_password')));
    await expect(setPassword('secret-password')).resolves.toBeNull();
  });

  it.each([
    ['a leaked password', ['pwned'], 'E31'],
    ['a short password', ['length'], 'E30'],
    ['a missing character kind', ['characters'], 'E33'],
    ['every reason, the leak first', ['length', 'characters', 'pwned'], 'E31'],
    ['a short password missing a kind', ['length', 'characters'], 'E33'],
    ['no reasons', [], 'E30'],
  ] as const)('maps a weak password with %s', async (_, reasons, expected) => {
    auth.updateUser.mockResolvedValue(failed(new AuthWeakPasswordError('weak', 422, [...reasons])));
    await expect(setPassword('secret-password')).resolves.toBe(expected);
  });

  it.each([
    ['a reauthentication request', api(400, 'reauthentication_needed'), 'E02'],
    ...COMMON_FAILURES,
    ['a lost session', api(401), 'E05'],
    ['a forbidden answer', api(403), 'E05'],
    ['an unexpected error', api(500), 'E02'],
  ])('maps %s', async (_, error, expected) => {
    auth.updateUser.mockResolvedValue(failed(error));
    await expect(setPassword('secret-password')).resolves.toBe(expected);
  });
});

describe('registerAccount (4.6)', () => {
  const result = { user_id: 'u1', is_registered: true, saved_story_id: null };
  const refreshed = () => auth.refreshSession.mockResolvedValue(ok({ session: {}, user: {} }));

  it('records the account with the consent', async () => {
    requests.register.mockResolvedValue(result);
    await expect(registerAccount(CONSENT)).resolves.toEqual({ ok: true, data: result });
    expect(requests.register).toHaveBeenCalledWith(CONSENT);
  });

  it('asks for a password on 409', async () => {
    requests.register.mockRejectedValue(httpError(409));
    await expect(registerAccount(CONSENT)).resolves.toEqual({ ok: false, error: 'password_required' });
  });

  it.each([401, 403])('refreshes the session once on %i and tries again', async (status) => {
    refreshed();
    requests.register.mockRejectedValueOnce(httpError(status)).mockResolvedValueOnce(result);
    await expect(registerAccount(CONSENT)).resolves.toEqual({ ok: true, data: result });
    expect(auth.refreshSession).toHaveBeenCalledOnce();
  });

  it('gives E05 on a second 401', async () => {
    refreshed();
    requests.register.mockRejectedValue(httpError(401));
    await expect(registerAccount(CONSENT)).resolves.toEqual({ ok: false, error: 'E05' });
    expect(requests.register).toHaveBeenCalledTimes(2);
  });

  it('gives E22 on a second 403 and reports it', async () => {
    refreshed();
    requests.register.mockRejectedValue(httpError(403));
    await expect(registerAccount(CONSENT)).resolves.toEqual({ ok: false, error: 'E22' });
    expect(warn).toHaveBeenCalledWith('registration error', { id: 'E22', status: 403 });
  });

  it('gives E05 when the refresh is refused', async () => {
    auth.refreshSession.mockResolvedValue(failed(api(400, 'refresh_token_not_found')));
    requests.register.mockRejectedValue(httpError(401));
    await expect(registerAccount(CONSENT)).resolves.toEqual({ ok: false, error: 'E05' });
  });

  it('gives E05 when the refresh brings no session', async () => {
    requests.register.mockRejectedValue(httpError(401));
    await expect(registerAccount(CONSENT)).resolves.toEqual({ ok: false, error: 'E05' });
  });

  it('gives E22 when the refresh has no connection', async () => {
    auth.refreshSession.mockResolvedValue(failed(network()));
    requests.register.mockRejectedValue(httpError(401));
    await expect(registerAccount(CONSENT)).resolves.toEqual({ ok: false, error: 'E22' });
  });

  it.each([
    [400, 'E06'],
    [422, 'E02'],
    [429, 'E03'],
  ])('maps %i to %s without retrying', async (status, expected) => {
    requests.register.mockRejectedValue(httpError(status));
    await expect(registerAccount(CONSENT)).resolves.toEqual({ ok: false, error: expected });
    expect(requests.register).toHaveBeenCalledOnce();
  });

  it('retries a server error once, silently', async () => {
    requests.register.mockRejectedValueOnce(httpError(503)).mockResolvedValueOnce(result);
    await expect(registerAccount(CONSENT)).resolves.toEqual({ ok: true, data: result });
  });

  it.each([
    ['a server error', httpError(500)],
    ['no response', httpError()],
    ['a timeout', new Error('timeout of 15000ms exceeded')],
  ])('gives E22 after %s twice', async (_, error) => {
    requests.register.mockRejectedValue(error);
    await expect(registerAccount(CONSENT)).resolves.toEqual({ ok: false, error: 'E22' });
    expect(requests.register).toHaveBeenCalledTimes(2);
  });
});

describe('saveChildren (4.7)', () => {
  const noa: NewChild = { child_nickname: 'Noa', birth_year: 2020, avatar_id: 'fox', interests: [] };
  const itai: NewChild = { child_nickname: 'איתי', birth_year: 2019, avatar_id: 'owl', interests: [] };
  const family = (...nicknames: string[]) => ({
    children: nicknames.map((child_nickname) => ({ child_nickname }) as FamilyChild),
    rules: defaultChildRules(),
    avatar_ids: [],
  });
  const retryRegistration = vi.fn<() => Promise<boolean>>();
  const refreshed = () => auth.refreshSession.mockResolvedValue(ok({ session: {}, user: {} }));

  beforeEach(() => {
    retryRegistration.mockReset().mockResolvedValue(true);
  });

  it('saves all the children in one request', async () => {
    requests.addChildren.mockResolvedValue(undefined);
    await expect(saveChildren([noa, itai], retryRegistration)).resolves.toEqual({ ok: true });
    expect(requests.addChildren).toHaveBeenCalledWith([noa, itai]);
  });

  it('refreshes the session once on 401 and tries again', async () => {
    refreshed();
    requests.addChildren.mockRejectedValueOnce(httpError(401)).mockResolvedValueOnce(undefined);
    await expect(saveChildren([noa], retryRegistration)).resolves.toEqual({ ok: true });
  });

  it.each([
    ['a second 401', () => refreshed(), 'E05'],
    ['a refused refresh', () => auth.refreshSession.mockResolvedValue(failed(api(400))), 'E05'],
    ['a refresh with no connection', () => auth.refreshSession.mockResolvedValue(failed(network())), 'E45'],
  ])('maps 401 with %s', async (_, arrange, expected) => {
    arrange();
    requests.addChildren.mockRejectedValue(httpError(401));
    await expect(saveChildren([noa], retryRegistration)).resolves.toEqual({ ok: false, error: expected });
  });

  it('records the account again on 403, then tries once more', async () => {
    requests.addChildren.mockRejectedValueOnce(httpError(403)).mockResolvedValueOnce(undefined);
    await expect(saveChildren([noa], retryRegistration)).resolves.toEqual({ ok: true });
    expect(retryRegistration).toHaveBeenCalledOnce();
  });

  it('gives E45 when recording the account again fails', async () => {
    retryRegistration.mockResolvedValue(false);
    requests.addChildren.mockRejectedValue(httpError(403));
    await expect(saveChildren([noa], retryRegistration)).resolves.toEqual({ ok: false, error: 'E45' });
    expect(requests.addChildren).toHaveBeenCalledOnce();
  });

  it('gives E45 on a second 403', async () => {
    requests.addChildren.mockRejectedValue(httpError(403));
    await expect(saveChildren([noa], retryRegistration)).resolves.toEqual({ ok: false, error: 'E45' });
    expect(retryRegistration).toHaveBeenCalledOnce();
  });

  describe('on 409', () => {
    beforeEach(() => {
      requests.addChildren.mockRejectedValue(httpError(409));
    });

    it('counts it as saved when every child is in the family now (lost response)', async () => {
      requests.listChildren.mockResolvedValue(family('noa', 'איתי'));
      await expect(saveChildren([noa, itai], retryRegistration)).resolves.toEqual({ ok: true });
    });

    it('names the children the family already has', async () => {
      requests.listChildren.mockResolvedValue(family(' NOA '));
      await expect(saveChildren([noa, itai], retryRegistration)).resolves.toEqual({
        ok: false,
        error: 'E41',
        duplicates: ['Noa'],
      });
    });

    it('gives E41 without names when the family cannot be read', async () => {
      requests.listChildren.mockRejectedValue(httpError(500));
      await expect(saveChildren([noa], retryRegistration)).resolves.toEqual({ ok: false, error: 'E41' });
    });
  });

  it.each([
    [400, 'E44'],
    [422, 'E02'],
    [429, 'E03'],
    [500, 'E45'],
    [undefined, 'E45'],
  ])('maps %s to %s without retrying', async (status, expected) => {
    requests.addChildren.mockRejectedValue(httpError(status));
    await expect(saveChildren([noa], retryRegistration)).resolves.toEqual({ ok: false, error: expected });
    expect(requests.addChildren).toHaveBeenCalledOnce();
  });
});
