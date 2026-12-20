/**
 * deviceStore -- the single gateway to on-device browser storage.
 *
 * Why: the app must run both as a website and as an installed phone app (PWA),
 * and must NOT use cookies. All persisted client state goes through here instead
 * of calling window.sessionStorage / window.localStorage directly, so there is
 * one controlled, SSR-safe, failure-tolerant place for it.
 *
 * Two scopes, matching the browser's two lifetimes:
 *   - session: cleared when the tab/app closes (e.g. auth session, one-off UI flags).
 *   - local:   persists across launches (e.g. remembered user id, theme, onboarding seen).
 *
 * Every call is wrapped: storage can throw (private mode, disabled storage, quota),
 * and `window` may be absent. Reads return null on failure; writes/removes no-op.
 */

type Scope = 'session' | 'local';

function backend(scope: Scope): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return scope === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

function makeApi(scope: Scope) {
  return {
    get(key: string): string | null {
      const s = backend(scope);
      if (!s) return null;
      try {
        return s.getItem(key);
      } catch {
        return null;
      }
    },
    set(key: string, value: string): void {
      const s = backend(scope);
      if (!s) return;
      try {
        s.setItem(key, value);
      } catch {
        /* ignore: private mode / quota */
      }
    },
    remove(key: string): void {
      const s = backend(scope);
      if (!s) return;
      try {
        s.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}

export const deviceStore = {
  session: makeApi('session'),
  local: makeApi('local'),
};
