import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosResponse } from 'axios';
import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from '../test/supabaseMock';
import { sendWithRefresh, sessionLost } from './apiCall';

const httpError = (status: number, detail?: string, code = 'ERR') =>
  new AxiosError('failed', code, undefined, null, { status, data: { detail } } as AxiosResponse);

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('sendWithRefresh', () => {
  it('answers with the data', async () => {
    expect(await sendWithRefresh(() => Promise.resolve(7))).toEqual({ ok: true, data: 7 });
  });

  it('gives the status and detail of a refusal', async () => {
    const sent = await sendWithRefresh(() => Promise.reject(httpError(409, 'nickname_taken')));
    expect(sent).toEqual({ ok: false, status: 409, detail: 'nickname_taken', timedOut: false });
  });

  it('marks a timeout', async () => {
    const sent = await sendWithRefresh(() => Promise.reject(new AxiosError('slow', 'ECONNABORTED')));
    expect(sent).toMatchObject({ ok: false, status: undefined, timedOut: true });
  });

  it('refreshes after a 401 and tries once more', async () => {
    supabase.auth.refreshSession.mockResolvedValue({ data: { session: {} }, error: null });
    const request = vi.fn().mockRejectedValueOnce(httpError(401)).mockResolvedValueOnce('done');
    expect(await sendWithRefresh(request)).toEqual({ ok: true, data: 'done' });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('stops at a second 401', async () => {
    supabase.auth.refreshSession.mockResolvedValue({ data: { session: {} }, error: null });
    const request = vi.fn().mockRejectedValue(httpError(401));
    expect(await sendWithRefresh(request)).toMatchObject({ ok: false, status: 401 });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('keeps the 401 when the refresh is refused', async () => {
    const request = vi.fn().mockRejectedValue(httpError(401));
    expect(await sendWithRefresh(request)).toMatchObject({ ok: false, status: 401 });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('is a failure with no answer when the refresh has no connection', async () => {
    supabase.auth.refreshSession.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('offline', 0) });
    const request = vi.fn().mockRejectedValue(httpError(401));
    expect(await sendWithRefresh(request)).toMatchObject({ ok: false, status: undefined });
  });
});

it('sessionLost tells the layout to sign out', () => {
  const lost = vi.fn();
  window.addEventListener('auth_error', lost);
  sessionLost();
  expect(lost).toHaveBeenCalledTimes(1);
  window.removeEventListener('auth_error', lost);
});
