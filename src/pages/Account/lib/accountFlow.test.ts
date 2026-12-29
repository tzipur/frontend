import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosResponse } from 'axios';
import { AuthApiError, AuthRetryableFetchError, AuthWeakPasswordError } from '@supabase/supabase-js';
import { supabase } from '../../../test/supabaseMock';
import {
  changePassword,
  checkPassword,
  deleteAccount,
  requestEmailChange,
  resendEmailCodes,
  verifyEmailCode,
} from './accountFlow';

const requests = vi.hoisted(() => ({ deleteAccount: vi.fn() }));
vi.mock('../../../api/account', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/account')>()),
  accountRequests: requests,
}));

const auth = supabase.auth;
const EMAIL = 'parent@example.com';
const NEW_EMAIL = 'new@example.com';

const ok = (data: unknown = {}) => ({ data, error: null });
const failed = (error: unknown) => ({ data: {}, error });
const api = (status: number, code?: string) => new AuthApiError('failed', status, code);
const httpError = (status: number, detail?: string) =>
  new AxiosError('failed', 'ERR', undefined, null, { status, data: { detail } } as AxiosResponse);

const getToken = vi.fn<() => Promise<string | undefined>>();

/** The session on the device: the parent's, with an access token to revoke. */
const signedIn = (id = 'u-1') =>
  auth.getSession.mockResolvedValue(ok({ session: { access_token: 'old-token', user: { id } } }));
const passwordAccepted = (id = 'u-1') => auth.signInWithPassword.mockResolvedValue(ok({ user: { id }, session: {} }));

beforeEach(() => {
  getToken.mockReset().mockResolvedValue('captcha-token');
  requests.deleteAccount.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('checkPassword (ACC 2.2)', () => {
  it('signs in again with the email and revokes the session it replaces', async () => {
    signedIn();
    passwordAccepted();
    expect(await checkPassword(EMAIL, 'Secret-pass1', getToken)).toBeNull();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: EMAIL,
      password: 'Secret-pass1',
      options: { captchaToken: 'captcha-token' },
    });
    expect(auth.admin.signOut).toHaveBeenCalledWith('old-token', 'local');
  });

  it('ignores a failure to revoke the old session', async () => {
    signedIn();
    passwordAccepted();
    auth.admin.signOut.mockRejectedValue(new Error('offline'));
    expect(await checkPassword(EMAIL, 'pw', getToken)).toBeNull();
  });

  it('is E-05 with no session to check against', async () => {
    expect(await checkPassword(EMAIL, 'pw', getToken)).toBe('E05');
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('is E-90 for a wrong password', async () => {
    signedIn();
    auth.signInWithPassword.mockResolvedValue(failed(api(400, 'invalid_credentials')));
    expect(await checkPassword(EMAIL, 'wrong', getToken)).toBe('ACC_E90');
    expect(auth.admin.signOut).not.toHaveBeenCalled();
  });

  it('tries a refused CAPTCHA once more, then is E-04', async () => {
    signedIn();
    auth.signInWithPassword.mockResolvedValue(failed(api(400, 'captcha_failed')));
    expect(await checkPassword(EMAIL, 'pw', getToken)).toBe('E04');
    expect(auth.signInWithPassword).toHaveBeenCalledTimes(2);
  });

  it('is E-03 when Supabase limits the tries', async () => {
    signedIn();
    auth.signInWithPassword.mockResolvedValue(failed(api(429, 'over_request_rate_limit')));
    expect(await checkPassword(EMAIL, 'pw', getToken)).toBe('E03');
  });

  it('is E-00 with no connection', async () => {
    signedIn();
    auth.signInWithPassword.mockResolvedValue(failed(new AuthRetryableFetchError('offline', 0)));
    expect(await checkPassword(EMAIL, 'pw', getToken)).toBe('E00');
  });

  it('reports a different account as switched, and keeps the other session', async () => {
    signedIn('u-1');
    passwordAccepted('u-2');
    expect(await checkPassword(EMAIL, 'pw', getToken)).toBe('switched');
    expect(auth.admin.signOut).not.toHaveBeenCalled();
  });
});

describe('requestEmailChange (ACC 4.1)', () => {
  it('asks Supabase to move the account', async () => {
    expect(await requestEmailChange(NEW_EMAIL)).toEqual({ ok: true, emailExists: false });
    expect(auth.updateUser).toHaveBeenCalledWith({ email: NEW_EMAIL });
  });

  it('goes on to the codes when the address has an account (ACC-LCK5)', async () => {
    auth.updateUser.mockResolvedValue(failed(api(422, 'email_exists')));
    expect(await requestEmailChange(NEW_EMAIL)).toEqual({ ok: true, emailExists: true });
  });

  it.each([
    ['email_address_invalid', 400, 'E10'],
    ['validation_failed', 422, 'E10'],
    ['over_email_send_rate_limit', 429, 'E12'],
  ])('maps %s to %s', async (code, status, error) => {
    auth.updateUser.mockResolvedValue(failed(api(status, code)));
    expect(await requestEmailChange(NEW_EMAIL)).toEqual({ ok: false, error });
  });

  it('refreshes a lost session once and tries again', async () => {
    auth.updateUser.mockResolvedValueOnce(failed(api(401, 'bad_jwt'))).mockResolvedValueOnce(ok({ user: {} }));
    auth.refreshSession.mockResolvedValue(ok({ session: {} }));
    expect(await requestEmailChange(NEW_EMAIL)).toEqual({ ok: true, emailExists: false });
    expect(auth.updateUser).toHaveBeenCalledTimes(2);
  });

  it("is E-05 when the session can't be refreshed", async () => {
    auth.updateUser.mockResolvedValue(failed(api(401, 'bad_jwt')));
    expect(await requestEmailChange(NEW_EMAIL)).toEqual({ ok: false, error: 'E05' });
  });
});

describe('resendEmailCodes', () => {
  it('sends both codes again, with the CAPTCHA', async () => {
    expect(await resendEmailCodes(NEW_EMAIL, false, getToken)).toEqual({ ok: true, emailExists: false });
    expect(auth.resend).toHaveBeenCalledWith({ type: 'email_change', email: NEW_EMAIL, options: { captchaToken: 'captcha-token' } });
  });

  it('is E-21 when asked too soon', async () => {
    auth.resend.mockResolvedValue(failed(api(429, 'over_email_send_rate_limit')));
    expect(await resendEmailCodes(NEW_EMAIL, false, getToken)).toEqual({ ok: false, error: 'E21' });
  });

  it('asks for the change again after email_exists, and E-12 there is E-21', async () => {
    auth.updateUser.mockResolvedValue(failed(api(429, 'over_email_send_rate_limit')));
    expect(await resendEmailCodes(NEW_EMAIL, true, getToken)).toEqual({ ok: false, error: 'E21' });
    expect(auth.resend).not.toHaveBeenCalled();
  });
});

describe('verifyEmailCode (ACC 4.2)', () => {
  it('verifies one code', async () => {
    expect(await verifyEmailCode(EMAIL, '123456')).toBeNull();
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: EMAIL, token: '123456', type: 'email_change' });
  });

  it('is E-20 for a wrong or expired code', async () => {
    auth.verifyOtp.mockResolvedValue(failed(api(403, 'otp_expired')));
    expect(await verifyEmailCode(EMAIL, '000000')).toBe('E20');
  });

  it('takes a refused last code as done when the email already changed', async () => {
    auth.verifyOtp.mockResolvedValue(failed(api(403, 'otp_expired')));
    auth.getUser.mockResolvedValue(ok({ user: { email: NEW_EMAIL } }));
    expect(await verifyEmailCode(NEW_EMAIL, '111111', { last: true })).toBeNull();
  });

  it('is E-20 for a refused last code while the email is still the old one', async () => {
    auth.verifyOtp.mockResolvedValue(failed(api(403, 'otp_expired')));
    auth.getUser.mockResolvedValue(ok({ user: { email: EMAIL } }));
    expect(await verifyEmailCode(NEW_EMAIL, '111111', { last: true })).toBe('E20');
  });

  it('is E-03 when limited and E-05 when the session is gone', async () => {
    auth.verifyOtp.mockResolvedValueOnce(failed(api(429)));
    expect(await verifyEmailCode(EMAIL, '123456')).toBe('E03');
    auth.verifyOtp.mockResolvedValueOnce(failed(api(401, 'bad_jwt')));
    expect(await verifyEmailCode(EMAIL, '123456')).toBe('E05');
  });
});

describe('changePassword (ACC 2.4)', () => {
  beforeEach(() => {
    signedIn();
    passwordAccepted();
  });

  it('checks the current password, then sends the new one with it', async () => {
    expect(await changePassword(EMAIL, 'Old-pass1', 'New-pass22', getToken)).toBeNull();
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'New-pass22', current_password: 'Old-pass1' });
  });

  it('stops at a wrong current password', async () => {
    auth.signInWithPassword.mockResolvedValue(failed(api(400, 'invalid_credentials')));
    expect(await changePassword(EMAIL, 'wrong', 'New-pass22', getToken)).toBe('ACC_E90');
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it.each([
    [api(422, 'same_password'), 'SIGN_E32'],
    [api(400, 'current_password_invalid'), 'ACC_E90'],
    [new AuthWeakPasswordError('weak', 422, ['pwned']), 'E31'],
    [new AuthWeakPasswordError('weak', 422, ['characters']), 'E33'],
    [new AuthWeakPasswordError('weak', 422, ['length']), 'E30'],
    [api(401, 'bad_jwt'), 'E05'],
  ])('maps a refused new password to %s', async (error, id) => {
    auth.updateUser.mockResolvedValue(failed(error));
    expect(await changePassword(EMAIL, 'Old-pass1', 'New-pass22', getToken)).toBe(id);
  });
});

describe('deleteAccount (ACC 4.3)', () => {
  beforeEach(() => {
    signedIn();
    passwordAccepted();
  });

  it('checks the password, then deletes', async () => {
    requests.deleteAccount.mockResolvedValue('deleted');
    expect(await deleteAccount(EMAIL, 'pw', getToken)).toBeNull();
    expect(requests.deleteAccount).toHaveBeenCalledTimes(1);
  });

  it('takes 404 as already gone', async () => {
    requests.deleteAccount.mockRejectedValue(httpError(404));
    expect(await deleteAccount(EMAIL, 'pw', getToken)).toBeNull();
  });

  it('does not delete after a wrong password', async () => {
    auth.signInWithPassword.mockResolvedValue(failed(api(400, 'invalid_credentials')));
    expect(await deleteAccount(EMAIL, 'wrong', getToken)).toBe('ACC_E90');
    expect(requests.deleteAccount).not.toHaveBeenCalled();
  });

  it.each([
    [403, 'reauthentication_required', 'ACC_E92'],
    [403, 'protected_account', 'ADM_E98'],
    [403, 'forbidden', 'E02'],
    [429, undefined, 'E03'],
    [500, undefined, 'ACC_E91'],
  ])('maps %s %s to %s', async (status, detail, id) => {
    requests.deleteAccount.mockRejectedValue(httpError(status, detail));
    expect(await deleteAccount(EMAIL, 'pw', getToken)).toBe(id);
  });

  it('is E-05 when the session is gone after a refresh', async () => {
    requests.deleteAccount.mockRejectedValue(httpError(401));
    expect(await deleteAccount(EMAIL, 'pw', getToken)).toBe('E05');
  });
});
