import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosResponse } from 'axios';
import { CaptchaError } from '../../../lib/turnstile';
import { APP_VERSION, platform, sendContact } from './contactFlow';

const requests = vi.hoisted(() => ({ sendContact: vi.fn() }));
vi.mock('../../../api/account', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/account')>()),
  accountRequests: requests,
}));

const MESSAGE = {
  topic: 'question',
  message: 'שלום',
  reply: false,
  reply_email: null,
  client_message_id: '00000000-0000-4000-8000-000000000000',
  app_version: '1.0.0',
  platform: 'web',
} as const;

const httpError = (status: number, detail?: string) =>
  new AxiosError('failed', 'ERR', undefined, null, { status, data: { detail } } as AxiosResponse);

const getToken = vi.fn<() => Promise<string | undefined>>();

beforeEach(() => {
  requests.sendContact.mockReset().mockResolvedValue(undefined);
  getToken.mockReset().mockResolvedValue('captcha-token');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('sendContact (PROF 4.2)', () => {
  it('sends a registered parent\'s message without a CAPTCHA', async () => {
    expect(await sendContact(MESSAGE, null)).toEqual({ ok: true });
    expect(requests.sendContact).toHaveBeenCalledWith({ ...MESSAGE, captcha_token: null });
  });

  it('sends a guest\'s message with the Turnstile token', async () => {
    expect(await sendContact(MESSAGE, getToken)).toEqual({ ok: true });
    expect(requests.sendContact).toHaveBeenCalledWith({ ...MESSAGE, captcha_token: 'captcha-token' });
  });

  it('tries a rejected token once more, then is E-04', async () => {
    requests.sendContact.mockRejectedValue(httpError(400, 'captcha_failed'));
    expect(await sendContact(MESSAGE, getToken)).toEqual({ ok: false, error: 'E04' });
    expect(requests.sendContact).toHaveBeenCalledTimes(2);
    expect(getToken).toHaveBeenCalledTimes(2);
  });

  it('is E-04 when the widget fails', async () => {
    getToken.mockRejectedValue(new CaptchaError());
    expect(await sendContact(MESSAGE, getToken)).toEqual({ ok: false, error: 'E04' });
    expect(requests.sendContact).not.toHaveBeenCalled();
  });

  it.each([
    [422, 'invalid_reply_email', 'E10'],
    [429, 'contact_daily_limit', 'PROF_E81'],
    [429, 'rate_limited', 'E03'],
    [422, 'validation', 'E02'],
    [403, 'forbidden', 'E02'],
    [503, 'contact_unavailable', 'PROF_E80'],
    [500, undefined, 'PROF_E80'],
  ])('maps %s %s to %s', async (status, detail, error) => {
    requests.sendContact.mockRejectedValue(httpError(status, detail));
    expect(await sendContact(MESSAGE, getToken)).toEqual({ ok: false, error });
  });

  it('is PROF E-80 with no answer at all', async () => {
    requests.sendContact.mockRejectedValue(new AxiosError('offline', 'ERR_NETWORK'));
    expect(await sendContact(MESSAGE, null)).toEqual({ ok: false, error: 'PROF_E80' });
  });

  it('is E-05 when the session is gone after a refresh', async () => {
    requests.sendContact.mockRejectedValue(httpError(401));
    expect(await sendContact(MESSAGE, null)).toEqual({ ok: false, error: 'E05' });
  });
});

describe('platform', () => {
  const standalone = (matches: boolean) =>
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches } as MediaQueryList);
  const agent = (value: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(value);

  it('is web in a browser tab, whatever the device', () => {
    standalone(false);
    agent('Mozilla/5.0 (Linux; Android 14)');
    expect(platform()).toBe('web');
  });

  it.each([
    ['Mozilla/5.0 (Linux; Android 14)', 'android'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'ios'],
    ['Mozilla/5.0 (Windows NT 10.0)', 'other'],
  ])('reads the installed app\'s system from %s', (userAgent, expected) => {
    standalone(true);
    agent(userAgent);
    expect(platform()).toBe(expected);
  });
});

it('sends package.json\'s version', () => {
  expect(APP_VERSION).toMatch(/^[\w.-]{1,20}$/);
});
