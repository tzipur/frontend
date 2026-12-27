import axios from 'axios';
import { supabase } from './supabase';
import { deviceStore } from './deviceStore';
import { guestToken } from './guestToken';
import { withTimeout } from './requestTimeout';
import { registrationRequests } from '../api/registration';
import type { ErrorId } from '../pages/Register/lib/errors';
import { resetLibraryViews } from './useLibraryView';

/**
 * Who is signed in on this device. The Supabase session is the identity
 * (SIGN 10); the keys below are what the screens read to tell a registered
 * parent from a guest.
 */

/** A registered parent is signed in here (SIGN 2.2 step 8, REG 4.6). */
export function markSignedIn(userId: string) {
  deviceStore.local.set('user_id', userId);
  deviceStore.session.set('active_user_id', userId);
  deviceStore.session.remove('guest_mode');
  deviceStore.session.remove('guest_user_id');
  deviceStore.setKnownUser();
  // A signed-in parent never sees the welcome slides again (SIGN 2.1).
  deviceStore.local.set('has_seen_onboarding', 'true');
  window.dispatchEvent(new Event('auth_changed'));
}

export type MeOutcome =
  | { kind: 'registered'; userId: string }
  | { kind: 'unregistered' }
  | { kind: 'failed'; error: ErrorId };

function failure(error: unknown): ErrorId {
  if (!axios.isAxiosError(error)) return 'E02';
  if (error.response) return error.response.status === 429 ? 'E03' : 'E02';
  return error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT' ? 'E01' : 'E00';
}

async function refreshed(): Promise<boolean> {
  try {
    const { data, error } = await withTimeout(supabase.auth.refreshSession());
    return !error && !!data.session;
  } catch {
    return false;
  }
}

/**
 * REG 2.3 / SIGN 4.7: whether the signed-in user finished registering.
 * A 404 means no account row yet. A 401 refreshes the session and asks once
 * more; a second 401 is a lost session (E-05).
 */
export async function fetchMe(): Promise<MeOutcome> {
  for (let tries = 0; ; tries++) {
    try {
      const me = await registrationRequests.getMe();
      if (me?.is_registered === true && typeof me.user_id === 'string' && me.user_id) {
        return { kind: 'registered', userId: me.user_id };
      }
      return { kind: 'unregistered' };
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status === 404) return { kind: 'unregistered' };
      if (status === 401) {
        if (tries === 0 && (await refreshed())) continue;
        return { kind: 'failed', error: 'E05' };
      }
      return { kind: 'failed', error: failure(error) };
    }
  }
}

interface SignOutOptions {
  /** Also forget the saved user id, which otherwise keeps the device on the sign-in pages (RootLayout). */
  forgetAccount?: boolean;
  /** The session can't be refreshed (REG E-05): end it even when it is a guest's. */
  lost?: boolean;
}

/**
 * Logging out on this device (PROF 2.5, SEC-20), or after a lost session.
 * Keeps the known-user flag. An email session is signed out of Supabase; a
 * new guest session waits for the first action that needs one (REG-LCK3).
 * A guest session is kept unless it is lost: an account from the nickname-and-PIN
 * days may live on it, and Registration adds an email to it there (REG-TBD9).
 */
export async function signOutOnDevice({ forgetAccount = false, lost = false }: SignOutOptions = {}) {
  deviceStore.clearOnLogout();
  // The library's searches and filters are this parent's (LIB 2.4).
  resetLibraryViews();
  if (forgetAccount) deviceStore.local.remove('user_id');
  deviceStore.session.remove('active_user_id');
  deviceStore.session.remove('guest_mode');
  deviceStore.session.remove('guest_user_id');
  guestToken.drop();
  window.dispatchEvent(new Event('auth_changed'));
  try {
    if (!lost) {
      const { data } = await withTimeout(supabase.auth.getSession());
      if (!data.session || data.session.user.is_anonymous) return;
    }
    await withTimeout(supabase.auth.signOut({ scope: 'local' }));
  } catch {
    // No connection: the device keys above are already cleared.
  }
}

/** Full-page loads, in one place so tests can watch them. */
export const pageLoad = {
  /** Loads `path` afresh: the in-memory caches and the Supabase client start over. */
  reloadAt(path: string) {
    window.location.assign(path);
  },
};

/** Logout waits this long for Supabase (PROF 2.4 step 2). */
export const LOGOUT_TIMEOUT_MS = 5_000;

/**
 * The menu's logout (PROF 2.4): end the session at Supabase, clear the device
 * but for the few keys PROF 2.5 keeps, and start over at '/'. The device is
 * cleared whatever Supabase answers, and offline Supabase isn't asked.
 * A nickname-and-code parent's anonymous session stays: that account lives on
 * it, and Registration adds an email to it there (REG-TBD9).
 */
export async function logOutAndReload() {
  let keepAuthSession = false;
  try {
    const { data } = await withTimeout(supabase.auth.getSession(), LOGOUT_TIMEOUT_MS);
    keepAuthSession = data.session?.user.is_anonymous === true;
    if (data.session && !keepAuthSession && navigator.onLine) {
      await withTimeout(supabase.auth.signOut({ scope: 'local' }), LOGOUT_TIMEOUT_MS);
    }
  } catch {
    // No answer in time: the device is cleared all the same.
  }
  deviceStore.clearForSignOut({ keepAuthSession });
  pageLoad.reloadAt('/');
}

/**
 * After the account was deleted (ACC 2.6): clear the device as logout does,
 * the known-user flag too, with no call to Supabase (the user is gone or
 * banned), and open Landing, which says so.
 */
export function leaveDeletedAccount() {
  deviceStore.clearForSignOut({ accountDeleted: true });
  pageLoad.reloadAt('/?account_deleted=1');
}
