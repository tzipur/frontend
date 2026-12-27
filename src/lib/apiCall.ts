import axios from 'axios';
import { refresh } from '../pages/Register/lib/authFlow';
import { notifyError } from '../pages/Register/lib/notify';

export type Sent<T> =
  | { ok: true; data: T }
  | { ok: false; status: number | undefined; detail: unknown; timedOut: boolean };

const failure = (error: unknown): Extract<Sent<never>, { ok: false }> => {
  if (!axios.isAxiosError(error)) return { ok: false, status: undefined, detail: undefined, timedOut: false };
  const data = error.response?.data as { detail?: unknown } | undefined;
  return {
    ok: false,
    status: error.response?.status,
    detail: data?.detail,
    timedOut: error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT',
  };
};

/**
 * One call to our backend. A 401 refreshes the session and tries once more;
 * a 401 after that, or a refresh that is refused, means the session is gone
 * (REG E-05). With no connection for the refresh, the call failed with no answer.
 */
export async function sendWithRefresh<T>(request: () => Promise<T>): Promise<Sent<T>> {
  let refreshed = false;
  for (;;) {
    try {
      return { ok: true, data: await request() };
    } catch (error) {
      const result = failure(error);
      if (result.status !== 401 || refreshed) return result;
      refreshed = true;
      const state = await refresh();
      if (state === 'lost') return result;
      if (state === 'offline') return { ...result, status: undefined };
    }
  }
}

/** E-05: a toast, then Login, as for any lost session (RootLayout's auth_error). */
export function sessionLost() {
  notifyError('E05');
  window.dispatchEvent(new Event('auth_error'));
}
