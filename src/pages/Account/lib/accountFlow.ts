import { accountRequests } from '../../../api/account';
import { sendWithRefresh } from '../../../lib/apiCall';
import { withTimeout } from '../../../lib/requestTimeout';
import { supabase } from '../../../lib/supabase';
import {
  call,
  commonError,
  hasCode,
  hasStatus,
  isRefusedCode,
  isSessionLost,
  refresh,
  unexpected,
  withCaptcha,
  type GetToken,
  type Problem,
} from '../../Register/lib/authFlow';
import { reportError, type AnyErrorId } from '../../Register/lib/errors';

/**
 * The account calls (ACC 2.2–2.4, 4.1–4.4) and how each failure maps to the
 * error catalog (ACC 9). Nothing here touches the screen.
 */

/** The password check signed in as someone else, which it can't with the same email: sign out. */
export type Switched = 'switched';

async function currentSession() {
  try {
    const { data } = await withTimeout(supabase.auth.getSession());
    return data.session;
  } catch {
    return null;
  }
}

/**
 * ACC 2.2: Supabase has no "check this password" call, so the app signs in
 * again with the session's email. The fresh session also tells the backend
 * when the password was checked (its amr). The session it replaces is
 * revoked on the server; a failure there is ignored (4.4).
 */
export async function checkPassword(email: string, password: string, getToken: GetToken): Promise<AnyErrorId | Switched | null> {
  const old = await currentSession();
  if (!old) return 'E05';
  const result = await withCaptcha(getToken, (captchaToken) =>
    call(() => supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })),
  );
  if (!result.ok) {
    const common = commonError(result.problem);
    if (common) return common;
    if (hasStatus(result.problem, 400)) return 'ACC_E90';
    return unexpected(result.problem);
  }
  if (result.data.user?.id !== old.user.id) return 'switched';
  void withTimeout(supabase.auth.admin.signOut(old.access_token, 'local')).catch(() => {});
  return null;
}

export type EmailRequest = { ok: true; emailExists: boolean } | { ok: false; error: AnyErrorId };

/**
 * ACC 4.1: asks Supabase to move the account to `email`. It sends a code to
 * the current address and one to the new. An address that has an account
 * goes on to step 2 all the same (ACC-LCK5).
 */
export async function requestEmailChange(email: string): Promise<EmailRequest> {
  for (let refreshed = false; ; refreshed = true) {
    const result = await call(() => supabase.auth.updateUser({ email }));
    if (result.ok) return { ok: true, emailExists: false };
    const problem = result.problem;
    if (hasCode(problem, 'email_exists')) return { ok: true, emailExists: true };
    if (hasCode(problem, 'email_address_invalid') || hasCode(problem, 'validation_failed')) return { ok: false, error: 'E10' };
    if (hasCode(problem, 'over_email_send_rate_limit')) return { ok: false, error: 'E12' };
    if (isSessionLost(problem)) {
      if (!refreshed && (await refresh()) === 'ok') continue;
      return { ok: false, error: 'E05' };
    }
    return { ok: false, error: commonError(problem) ?? unexpected(problem) };
  }
}

/**
 * New codes on 11 (REG 4.4 with type email_change), which sends both again.
 * After email_exists, 4.1 is asked again instead. Too soon is E-21.
 */
export async function resendEmailCodes(email: string, emailExists: boolean, getToken: GetToken): Promise<EmailRequest> {
  if (emailExists) {
    const again = await requestEmailChange(email);
    return again.ok || again.error !== 'E12' ? again : { ok: false, error: 'E21' };
  }
  const result = await withCaptcha(getToken, (captchaToken) =>
    call(() => supabase.auth.resend({ type: 'email_change', email, options: { captchaToken } })),
  );
  if (result.ok) return { ok: true, emailExists: false };
  const problem = result.problem;
  if (hasCode(problem, 'over_email_send_rate_limit')) return { ok: false, error: 'E21' };
  const common = commonError(problem);
  if (common) return { ok: false, error: common };
  if (isSessionLost(problem)) return { ok: false, error: 'E05' };
  return { ok: false, error: unexpected(problem) };
}

async function emailIs(email: string): Promise<boolean> {
  const result = await call(() => supabase.auth.getUser());
  return result.ok && result.data.user?.email?.toLowerCase() === email;
}

/**
 * ACC 4.2: one of the two codes. The second one, refused after a lost
 * response, may already have worked: the user's email then is the new one.
 */
export async function verifyEmailCode(email: string, code: string, { last = false } = {}): Promise<AnyErrorId | null> {
  const result = await call(() => supabase.auth.verifyOtp({ email, token: code, type: 'email_change' }));
  if (result.ok) return null;
  const problem = result.problem;
  if (problem.kind === 'timeout') return 'E01';
  if (problem.kind === 'network') return 'E00';
  if (hasStatus(problem, 429)) return 'E03';
  if (isRefusedCode(problem)) return last && (await emailIs(email)) ? null : 'E20';
  if (isSessionLost(problem)) return 'E05';
  return unexpected(problem);
}

function weakPasswordError(problem: Problem): AnyErrorId {
  const reasons = problem.kind === 'api' ? problem.reasons : [];
  if (reasons.includes('pwned')) return 'E31';
  return reasons.includes('characters') ? 'E33' : 'E30';
}

/** ACC 2.4 steps 2–3: the password check, then the new password with the current one. */
export async function changePassword(
  email: string,
  current: string,
  next: string,
  getToken: GetToken,
): Promise<AnyErrorId | Switched | null> {
  const checked = await checkPassword(email, current, getToken);
  if (checked) return checked;
  const result = await call(() => supabase.auth.updateUser({ password: next, current_password: current }));
  if (result.ok) return null;
  const problem = result.problem;
  if (hasCode(problem, 'same_password')) return 'SIGN_E32';
  if (hasCode(problem, 'current_password_invalid') || hasCode(problem, 'invalid_credentials')) return 'ACC_E90';
  if (hasCode(problem, 'weak_password')) return weakPasswordError(problem);
  const common = commonError(problem);
  if (common) return common;
  if (isSessionLost(problem)) return 'E05';
  return unexpected(problem);
}

/**
 * ACC 2.2, then 4.3: deletes the account. 200, 202 and 404 all mean it is
 * gone or going (2.6). Too old a password check is E-92.
 */
export async function deleteAccount(email: string, password: string, getToken: GetToken): Promise<AnyErrorId | Switched | null> {
  const checked = await checkPassword(email, password, getToken);
  if (checked) return checked;
  const sent = await sendWithRefresh(() => accountRequests.deleteAccount());
  if (sent.ok || sent.status === 404) return null;
  if (sent.status === 401) return 'E05';
  if (sent.status === 403) {
    if (sent.detail === 'reauthentication_required') return 'ACC_E92';
    // A staff account (ADM-LCK2): its delete row is hidden, but the address can still be typed.
    if (sent.detail === 'protected_account') return 'ADM_E98';
    reportError('E02', 403);
    return 'E02';
  }
  if (sent.status === 429) return 'E03';
  reportError('ACC_E91', sent.status);
  return 'ACC_E91';
}
