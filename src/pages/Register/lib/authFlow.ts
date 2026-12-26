import axios from 'axios';
import {
  isAuthError,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
  isAuthWeakPasswordError,
} from '@supabase/supabase-js';
import { supabase } from '../../../lib/supabase';
import { TimeoutError, withTimeout } from '../../../lib/requestTimeout';
import { CaptchaError } from '../../../lib/turnstile';
import type { RegConsent } from '../../../lib/deviceStore';
import { registrationRequests, type NewChild, type RegistrationResult } from '../../../api/registration';
import { reportError, type ErrorId } from './errors';
import { nicknameKey } from './validation';

/**
 * The registration calls and how each failure maps to the error catalog
 * (REG 4.1–4.7, 9.1). Nothing here touches the screen; callers get an error
 * id, or null on success. Sign-in (pages/Login/lib/signInFlow) builds on the
 * exported helpers.
 */

export type GetToken = () => Promise<string | undefined>;

export type Problem =
  | { kind: 'timeout' }
  | { kind: 'network' }
  | { kind: 'captcha' }
  | { kind: 'api'; status: number; code?: string; sessionMissing: boolean; reasons: string[] }
  | { kind: 'unknown' };

export type Result<T> = { ok: true; data: T } | { ok: false; problem: Problem };

function classify(error: unknown): Problem {
  if (error instanceof TimeoutError) return { kind: 'timeout' };
  if (error instanceof CaptchaError) return { kind: 'captcha' };
  if (isAuthRetryableFetchError(error)) {
    // Status 0 means the request never got an answer; otherwise a gateway or server error.
    if (!error.status) return { kind: 'network' };
    return { kind: 'api', status: error.status, sessionMissing: false, reasons: [] };
  }
  if (isAuthError(error)) {
    return {
      kind: 'api',
      status: error.status ?? 0,
      code: error.code,
      sessionMissing: isAuthSessionMissingError(error),
      reasons: isAuthWeakPasswordError(error) ? error.reasons : [],
    };
  }
  if (error instanceof TypeError) return { kind: 'network' };
  return { kind: 'unknown' };
}

/** Runs a Supabase call with the 15-second limit. Supabase reports most errors in `error`, some by throwing. */
export async function call<R extends { data: unknown; error: unknown }>(request: () => Promise<R>): Promise<Result<R['data']>> {
  try {
    const { data, error } = await withTimeout(request());
    return error ? { ok: false, problem: classify(error) } : { ok: true, data };
  } catch (error) {
    return { ok: false, problem: classify(error) };
  }
}

const SESSION_CODES = new Set(['no_authorization', 'bad_jwt', 'session_not_found']);

export function isSessionLost(problem: Problem): boolean {
  if (problem.kind !== 'api') return false;
  if (problem.sessionMissing || problem.status === 401) return true;
  if (problem.code && SESSION_CODES.has(problem.code)) return true;
  return problem.status === 403 && problem.code !== 'otp_expired';
}

export const hasCode = (problem: Problem, code: string) => problem.kind === 'api' && problem.code === code;
export const hasStatus = (problem: Problem, status: number) => problem.kind === 'api' && problem.status === status;

/** A wrong, expired or already used code (403 otp_expired), as opposed to a lost session. */
export const isRefusedCode = (problem: Problem) =>
  hasCode(problem, 'otp_expired') ||
  (hasStatus(problem, 403) && !(problem.kind === 'api' && problem.code && SESSION_CODES.has(problem.code)));

/** E-00, E-01, E-03 and E-04 mean the same on every call. */
export function commonError(problem: Problem): ErrorId | null {
  if (problem.kind === 'timeout') return 'E01';
  if (problem.kind === 'network') return 'E00';
  if (problem.kind === 'captcha' || hasCode(problem, 'captcha_failed')) return 'E04';
  if (hasStatus(problem, 429)) return 'E03';
  return null;
}

export function unexpected(problem: Problem | number | undefined): ErrorId {
  const status = typeof problem === 'object' ? (problem.kind === 'api' ? problem.status : undefined) : problem;
  reportError('E02', status);
  return 'E02';
}

/** A rejected CAPTCHA gets a fresh token and one silent retry; then E-04. */
export async function withCaptcha<T>(
  getToken: GetToken,
  attempt: (captchaToken: string | undefined) => Promise<Result<T>>,
): Promise<Result<T>> {
  for (let tries = 0; ; tries++) {
    let token: string | undefined;
    try {
      token = await getToken();
    } catch {
      return { ok: false, problem: { kind: 'captcha' } };
    }
    const result = await attempt(token);
    if (result.ok || !hasCode(result.problem, 'captcha_failed') || tries > 0) return result;
  }
}

async function hasSession(): Promise<boolean> {
  try {
    const { data } = await withTimeout(supabase.auth.getSession());
    return !!data.session;
  } catch {
    return false;
  }
}

/** REG 4.1: an anonymous user for a visitor with no session. */
export async function startAnonymousSession(getToken: GetToken): Promise<ErrorId | null> {
  const result = await withCaptcha(getToken, (captchaToken) =>
    call(() => supabase.auth.signInAnonymously({ options: { captchaToken } })),
  );
  if (result.ok) return null;
  return commonError(result.problem) ?? unexpected(result.problem);
}

/**
 * Lazy 4.1 (REG-LCK3): a visitor gets an anonymous session on the first
 * action that needs one. A visitor who already has a session keeps it.
 */
export async function ensureSession(getToken: GetToken): Promise<ErrorId | null> {
  return (await hasSession()) ? null : startAnonymousSession(getToken);
}

export type SendResult = { ok: true; emailExists: boolean } | { ok: false; error: ErrorId };

/**
 * REG 4.8: the owner of an address that already has an account gets an email
 * about the attempt. Not awaited, and a failure is ignored, so the screen moves
 * on exactly as after a real send.
 */
function tellExistingAccount(email: string): void {
  registrationRequests.noticeExistingAccount(email).catch(() => {});
}

/**
 * REG 4.2: attaches the email and sends the code. An address that already
 * has an account counts as success, so the screen never tells (REG-LCK12);
 * its owner is told by email instead (4.8).
 */
export async function sendCode(email: string, getToken: GetToken): Promise<SendResult> {
  const started = await ensureSession(getToken);
  if (started) return { ok: false, error: started };
  for (let tries = 0; ; tries++) {
    const result = await call(() => supabase.auth.updateUser({ email }));
    if (result.ok) return { ok: true, emailExists: false };
    const problem = result.problem;
    if (hasCode(problem, 'email_exists')) {
      tellExistingAccount(email);
      return { ok: true, emailExists: true };
    }
    if (isSessionLost(problem)) {
      // A guest with nothing stored yet gets a new anonymous session and one retry.
      if (tries > 0) return { ok: false, error: 'E05' };
      const error = await startAnonymousSession(getToken);
      if (error) return { ok: false, error };
      continue;
    }
    if (hasCode(problem, 'email_address_invalid') || hasCode(problem, 'validation_failed')) {
      return { ok: false, error: 'E10' };
    }
    if (hasCode(problem, 'over_email_send_rate_limit')) return { ok: false, error: 'E12' };
    return { ok: false, error: commonError(problem) ?? unexpected(problem) };
  }
}

/** True when the session, once refreshed, belongs to a verified user. */
async function isVerified(): Promise<boolean> {
  const result = await call(() => supabase.auth.refreshSession());
  return result.ok && result.data.user?.is_anonymous === false;
}

/**
 * REG 4.3: checks the code. After a lost response the code may already have
 * worked, so a refused code is checked against the refreshed session first.
 */
export async function verifyCode(
  email: string,
  token: string,
  { afterLostResponse = false } = {},
): Promise<ErrorId | null> {
  const result = await call(() => supabase.auth.verifyOtp({ email, token, type: 'email_change' }));
  if (result.ok) return null;
  const problem = result.problem;
  if (problem.kind === 'timeout') return 'E01';
  if (problem.kind === 'network') return 'E00';
  if (hasStatus(problem, 429)) return 'E03';
  if (isRefusedCode(problem)) return afterLostResponse && (await isVerified()) ? null : 'E20';
  if (isSessionLost(problem)) return 'E05';
  return unexpected(problem);
}

/**
 * REG 4.4: a new code. When 4.2 answered email_exists, 4.2 is called again
 * instead, and behaves like a real resend.
 */
export async function resendCode(email: string, emailExists: boolean, getToken: GetToken): Promise<SendResult> {
  if (emailExists) {
    const result = await sendCode(email, getToken);
    return result.ok || result.error !== 'E12' ? result : { ok: false, error: 'E21' };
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

/** REG 4.5: the account's first password. */
export async function setPassword(password: string): Promise<ErrorId | null> {
  const result = await call(() => supabase.auth.updateUser({ password }));
  if (result.ok) return null;
  const problem = result.problem;
  // A retry after a lost response sets the same password again, which Supabase refuses. It is already set.
  if (hasCode(problem, 'same_password')) return null;
  if (hasCode(problem, 'weak_password')) {
    const reasons = problem.kind === 'api' ? problem.reasons : [];
    if (reasons.includes('pwned')) return 'E31';
    return reasons.includes('characters') ? 'E33' : 'E30';
  }
  if (hasCode(problem, 'reauthentication_needed')) return unexpected(problem);
  const common = commonError(problem);
  if (common) return common;
  if (isSessionLost(problem)) return 'E05';
  return unexpected(problem);
}

export const httpStatus = (error: unknown) => (axios.isAxiosError(error) ? error.response?.status : undefined);

/** Refreshes the session; a refusal means it's gone (E-05), no connection means try later. */
export async function refresh(): Promise<'ok' | 'lost' | 'offline'> {
  const result = await call(() => supabase.auth.refreshSession());
  if (result.ok && result.data.session) return 'ok';
  if (!result.ok && (result.problem.kind === 'timeout' || result.problem.kind === 'network')) return 'offline';
  return 'lost';
}

export type RegisterOutcome =
  | { ok: true; data: RegistrationResult }
  | { ok: false; error: ErrorId | 'password_required' };

/** REG 4.6: records the account and the consent. Idempotent, so retrying is safe. */
export async function registerAccount(consent: RegConsent): Promise<RegisterOutcome> {
  let refreshed = false;
  let retried = false;
  for (;;) {
    let status: number | undefined;
    try {
      return { ok: true, data: await registrationRequests.register(consent) };
    } catch (error) {
      status = httpStatus(error);
    }
    if (status === 409) return { ok: false, error: 'password_required' };
    if (status === 401 || status === 403) {
      if (refreshed) {
        if (status === 401) return { ok: false, error: 'E05' };
        reportError('E22', status);
        return { ok: false, error: 'E22' };
      }
      refreshed = true;
      const state = await refresh();
      if (state === 'lost') return { ok: false, error: 'E05' };
      if (state === 'offline') {
        reportError('E22');
        return { ok: false, error: 'E22' };
      }
      continue;
    }
    if (status === 400) return { ok: false, error: 'E06' };
    if (status === 422) return { ok: false, error: unexpected(status) };
    if (status === 429) return { ok: false, error: 'E03' };
    // A server error, no connection or no response: one silent retry.
    if (!retried) {
      retried = true;
      continue;
    }
    reportError('E22', status);
    return { ok: false, error: 'E22' };
  }
}

export type SaveOutcome = { ok: true } | { ok: false; error: ErrorId; duplicates?: string[] };

/**
 * After a 409 the children may exist from a lost response. If every one is
 * in the family now, it worked; otherwise the ones found are the duplicates.
 */
async function resolveConflict(children: NewChild[]): Promise<SaveOutcome> {
  try {
    const { children: family } = await registrationRequests.listChildren();
    const existing = new Set(family.map((child) => nicknameKey(child.child_nickname)));
    const found = children.filter((child) => existing.has(nicknameKey(child.child_nickname)));
    if (found.length === children.length) return { ok: true };
    return { ok: false, error: 'E41', duplicates: found.map((child) => child.child_nickname) };
  } catch {
    return { ok: false, error: 'E41' };
  }
}

/** REG 4.7: saves all the children in one request, all or none. */
export async function saveChildren(
  children: NewChild[],
  retryRegistration: () => Promise<boolean>,
): Promise<SaveOutcome> {
  let refreshed = false;
  let registeredAgain = false;
  for (;;) {
    let status: number | undefined;
    try {
      await registrationRequests.addChildren(children);
      return { ok: true };
    } catch (error) {
      status = httpStatus(error);
    }
    if (status === 401) {
      if (refreshed) return { ok: false, error: 'E05' };
      refreshed = true;
      const state = await refresh();
      if (state === 'lost') return { ok: false, error: 'E05' };
      if (state === 'offline') return { ok: false, error: 'E45' };
      continue;
    }
    if (status === 403) {
      // The caller isn't registered yet: record the account again, then retry once.
      if (registeredAgain || !(await retryRegistration())) return { ok: false, error: 'E45' };
      registeredAgain = true;
      continue;
    }
    if (status === 409) return resolveConflict(children);
    if (status === 400) return { ok: false, error: 'E44' };
    if (status === 422) return { ok: false, error: unexpected(status) };
    if (status === 429) return { ok: false, error: 'E03' };
    return { ok: false, error: 'E45' };
  }
}
