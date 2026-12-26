import { supabase } from '../../../lib/supabase';
import { withTimeout } from '../../../lib/requestTimeout';
import { deviceStore } from '../../../lib/deviceStore';
import { guestToken } from '../../../lib/guestToken';
import { recoverySession } from '../../../lib/recoverySession';
import { fetchMe, markSignedIn } from '../../../lib/account';
import { registrationRequests } from '../../../api/registration';
import {
  call,
  commonError,
  hasCode,
  hasStatus,
  httpStatus,
  isRefusedCode,
  isSessionLost,
  refresh,
  unexpected,
  withCaptcha,
  type GetToken,
  type Problem,
} from '../../Register/lib/authFlow';
import type { AnyErrorId, ErrorId } from '../../Register/lib/errors';

/**
 * The sign-in and password-reset calls (SIGN 4.1–4.6) and how each failure
 * maps to the error catalog (SIGN 9). Nothing here touches the screen.
 */

/**
 * SIGN 4.1. Every refusal is the same E-10, whatever Supabase says, so the
 * screen never tells whether an address has an account (SIGN-LCK2).
 * The guest token is copied first, since success replaces the guest session.
 */
export async function signIn(email: string, password: string, getToken: GetToken): Promise<AnyErrorId | null> {
  await guestToken.copy();
  const result = await withCaptcha(getToken, (captchaToken) =>
    call(() => supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })),
  );
  if (result.ok) {
    deviceStore.setKnownUser();
    return null;
  }
  guestToken.drop();
  const problem = result.problem;
  const common = commonError(problem);
  if (common) return common;
  if (hasStatus(problem, 400)) return 'SIGN_E10';
  return unexpected(problem);
}

/**
 * SIGN 4.2: emails a recovery code if the address has an account. Supabase
 * answers the same either way. 'rate_limited' is a 429 for this address: on
 * 04a it counts as sent (SEC-33), on 04b it is E-21.
 */
export async function sendRecoveryCode(
  email: string,
  getToken: GetToken,
): Promise<ErrorId | 'SIGN_E11' | 'rate_limited' | null> {
  const result = await withCaptcha(getToken, (captchaToken) =>
    call(() => supabase.auth.resetPasswordForEmail(email, { captchaToken })),
  );
  if (result.ok) return null;
  const problem = result.problem;
  if (hasCode(problem, 'over_email_send_rate_limit')) return 'rate_limited';
  if (hasCode(problem, 'validation_failed') || hasCode(problem, 'email_address_invalid')) return 'SIGN_E11';
  return commonError(problem) ?? unexpected(problem);
}

type Auth = ReturnType<typeof recoverySession.client>['auth'];

/** True when this client now holds a non-anonymous session for this address. */
async function signedInAs(auth: Auth, email: string): Promise<boolean> {
  try {
    const { data } = await withTimeout(auth.getSession());
    const user = data.session?.user;
    return !!user && !user.is_anonymous && user.email?.toLowerCase() === email;
  } catch {
    return false;
  }
}

/**
 * SIGN 4.3: checks the recovery code. A correct one opens the parent's
 * session in recoverySession only; this device's own session, a guest's or
 * none, stays as it is until the new password is saved. After a lost response
 * the code may already have worked, so a refused code is checked against the
 * held session first.
 */
export async function verifyRecoveryCode(
  email: string,
  code: string,
  { afterLostResponse = false } = {},
): Promise<ErrorId | null> {
  const auth = recoverySession.client().auth;
  const result = await call(() => auth.verifyOtp({ email, token: code, type: 'recovery' }));
  if (result.ok || (afterLostResponse && (await signedInAs(auth, email)))) {
    deviceStore.setKnownUser();
    return null;
  }
  const problem = result.problem;
  if (problem.kind === 'timeout') return 'E01';
  if (problem.kind === 'network') return 'E00';
  if (hasStatus(problem, 429)) return 'E03';
  if (isRefusedCode(problem)) return 'E20';
  if (isSessionLost(problem)) return 'E05';
  return unexpected(problem);
}

/**
 * SIGN 4.4: the new password, saved with the session the code opened.
 * Unlike registration, the same password again is an error (E-32).
 */
export async function setNewPassword(password: string): Promise<AnyErrorId | null> {
  const held = recoverySession.current();
  if (!held) return 'E05';
  const result = await call(() => held.auth.updateUser({ password }));
  if (result.ok) return null;
  const problem = result.problem;
  if (hasCode(problem, 'same_password')) return 'SIGN_E32';
  if (hasCode(problem, 'weak_password')) {
    const reasons = problem.kind === 'api' ? problem.reasons : [];
    if (reasons.includes('pwned')) return 'E31';
    return reasons.includes('characters') ? 'E33' : 'E30';
  }
  const common = commonError(problem);
  if (common) return common;
  if (isSessionLost(problem)) return 'E05';
  return unexpected(problem);
}

/** Why handing the session over failed. A refresh token that no longer works means it is gone (E-05). */
function adoptError(problem: Problem): ErrorId {
  const common = commonError(problem);
  if (common) return common;
  if (isSessionLost(problem) || hasCode(problem, 'refresh_token_not_found') || hasCode(problem, 'refresh_token_already_used')) {
    return 'E05';
  }
  return unexpected(problem);
}

/**
 * After SIGN 4.4: the session the code opened becomes this device's session,
 * so the parent is signed in only now, with the code and the new password
 * both done. The guest token is copied first, since this replaces the guest
 * session. Nothing held means it was handed over already, so a retry is safe.
 */
export async function adoptRecoverySession(): Promise<ErrorId | null> {
  const held = recoverySession.current();
  if (!held) return null;
  const current = await call(() => held.auth.getSession());
  if (!current.ok) return adoptError(current.problem);
  const session = current.data.session;
  if (!session) return 'E05';
  const { access_token, refresh_token } = session;
  // A retry after an answer that came too late: the device may hold it already.
  if (await deviceHolds(access_token)) {
    recoverySession.release();
    return null;
  }
  await guestToken.copy();
  const result = await call(() => supabase.auth.setSession({ access_token, refresh_token }));
  if (!result.ok) {
    // After a timeout the hand-over may still land, so the token stays for the retry.
    if (result.problem.kind !== 'timeout') guestToken.drop();
    return adoptError(result.problem);
  }
  recoverySession.release();
  return null;
}

async function deviceHolds(accessToken: string): Promise<boolean> {
  try {
    const { data } = await withTimeout(supabase.auth.getSession());
    return data.session?.access_token === accessToken;
  } catch {
    return false;
  }
}

/** SIGN 4.5: ends the account's other sessions. A lost session is refreshed once. False on failure (E-33). */
export async function signOutOthers(): Promise<boolean> {
  for (let tries = 0; tries < 2; tries++) {
    try {
      const { error } = await withTimeout(supabase.auth.signOut({ scope: 'others' }));
      if (!error) return true;
      if (error.status !== 401 || (await refresh()) !== 'ok') return false;
    } catch {
      return false;
    }
  }
  return false;
}

export interface MoveResult {
  movedStoryId: string | null;
  /** E-40 can be retried while the token is still held; E-41 and the rest can't. */
  error: AnyErrorId | null;
}

/**
 * SIGN 4.6 with the held guest token, if any. The token is dropped once the
 * backend answers, except after a server error or no answer, so E-40's
 * נסו שוב can send it again while the app stays open.
 */
export async function moveHeldGuestStory(): Promise<MoveResult> {
  for (let refreshedOnce = false; ; refreshedOnce = true) {
    const token = guestToken.peek();
    if (!token) return { movedStoryId: null, error: null };
    let status: number | undefined;
    try {
      const movedStoryId = await registrationRequests.moveGuestStory(token);
      guestToken.drop();
      return { movedStoryId, error: null };
    } catch (error) {
      status = httpStatus(error);
    }
    if (status === 401 && !refreshedOnce && (await refresh()) === 'ok') continue;
    // Not registered yet: keep the token for after REG 4.6 (SIGN 2.5).
    if (status === 409) return { movedStoryId: null, error: null };
    if (status === undefined || status >= 500) return { movedStoryId: null, error: 'SIGN_E40' };
    guestToken.drop();
    if (status === 400) return { movedStoryId: null, error: 'SIGN_E41' };
    if (status === 429) return { movedStoryId: null, error: 'E03' };
    return { movedStoryId: null, error: unexpected(status) };
  }
}

export type FinishOutcome =
  | { kind: 'registered'; movedStoryId: string | null; moveError: AnyErrorId | null }
  | { kind: 'unregistered' }
  | { kind: 'failed'; error: ErrorId };

/**
 * After a sign-in or a new password (SIGN 2.2 steps 5–7): REG 2.3 asks
 * whether the account is registered. A registered parent is marked signed in
 * here and gets the guest story moved; an unregistered one finishes
 * Registration first, which moves the story after REG 4.6.
 */
export async function finishSignIn(): Promise<FinishOutcome> {
  const me = await fetchMe();
  if (me.kind === 'unregistered') return me;
  if (me.kind === 'failed') return me;
  markSignedIn(me.userId);
  const moved = await moveHeldGuestStory();
  return { kind: 'registered', movedStoryId: moved.movedStoryId, moveError: moved.error };
}

