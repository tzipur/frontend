import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { api } from './api';
import { authRequests } from './auth';

describe('authRequests.login (nickname and PIN)', () => {
  const adapter = vi.fn<AxiosAdapter>();
  const original = api.defaults.adapter;
  const authError = vi.fn();

  const fail = (status: number) => (config: InternalAxiosRequestConfig) =>
    Promise.reject(
      new AxiosError('failed', 'ERR_BAD_RESPONSE', config, null, {
        data: {},
        status,
        statusText: '',
        headers: {},
        config,
      }),
    );

  beforeEach(() => {
    api.defaults.adapter = adapter;
    adapter.mockReset();
    window.addEventListener('auth_error', authError);
  });
  afterEach(() => {
    api.defaults.adapter = original;
    window.removeEventListener('auth_error', authError);
  });

  it.each([401, 403])('a %i (wrong PIN, or no session) is left to the PIN screen: no app-wide logout', async (status) => {
    adapter.mockImplementation(fail(status));

    await expect(authRequests.login({ nickname: 'כהן', code: '0000', user_id: 'u-1' })).rejects.toMatchObject({
      response: { status },
    });

    expect(adapter.mock.calls[0][0].handlesAuthErrors).toBe(true);
    expect(authError).not.toHaveBeenCalled();
  });
});
