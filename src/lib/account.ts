import axios from 'axios';
import { supabase } from './supabase';
import { deviceStore } from './deviceStore';
import { guestToken } from './guestToken';
import { withTimeout } from './requestTimeout';
import { registrationRequests } from '../api/registration';
import type { ErrorId } from '../pages/Register/lib/errors';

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
  /** Also forget the saved user id. A nickname-and-PIN login needs it, so plain logout keeps it. */
  forgetAccount?: boolean;
  /** The session can't be refreshed (REG E-05): end it even when it is a guest's. */
  lost?: boolean;
}

/**
 * Logging out on this device (PROF 2.5, SEC-20), or after a lost session.
 * Keeps the known-user flag. An email session is signed out of Supabase and
 * a guest session takes its place, as on app open. A guest session is kept
 * unless it is lost: a nickname-and-PIN account lives on it.
 */
export async function signOutOnDevice({ forgetAccount = false, lost = false }: SignOutOptions = {}) {
  deviceStore.clearOnLogout();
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
    await withTimeout(supabase.auth.signInAnonymously());
  } catch {
    // No connection: the next app open asks again.
  }
}
