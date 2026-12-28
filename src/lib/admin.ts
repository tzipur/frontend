import type { Session } from '@supabase/supabase-js';

/**
 * The admin pages (ADM). The web build turns them on with VITE_ADMIN_ENABLED=true;
 * the phone app build leaves it unset, so it has no /admin routes (ADM-LCK1).
 * Vite replaces the value at build time, so a build without it drops the pages' code.
 */
export const ADMIN_ENABLED = import.meta.env.VITE_ADMIN_ENABLED === 'true';

/** A code older than this asks for a fresh one (ADM-LCK3, ADMIN_MFA_MAX_AGE_HOURS). */
export const MFA_MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** No input on an admin page for this long signs out on this device (ADM 2.3). */
export const ADMIN_IDLE_MS = 30 * 60 * 1000;

/**
 * A staff account: app_metadata.role is admin (ADM-LCK2). The app reads it only
 * to choose what to show; the backend checks it again on every call (ADM 2.2).
 */
export function isAdminSession(session: Session | null | undefined): boolean {
  const user = session?.user;
  if (!user || user.is_anonymous) return false;
  return (user.app_metadata as { role?: unknown } | undefined)?.role === 'admin';
}

/** Where to go after the admin signs in: next when it is an admin page, otherwise /admin (SIGN 2.2, ADM 2.1). */
export function adminTarget(next: string | null | undefined): string {
  if (next && /^\/admin(?:[/?#]|$)/.test(next) && !next.includes('//') && !next.includes('\\')) return next;
  return '/admin';
}

/** Login, back to `path` after (ADM 2.1). */
export const loginFor = (path: string) => `/login?next=${encodeURIComponent(path)}`;

/** 37, back to `path` after the code (ADM 2.3). */
export const mfaFor = (path: string) => `/admin/mfa?next=${encodeURIComponent(path)}`;

interface Claims {
  aal?: unknown;
  amr?: unknown;
}

function claimsOf(token: string): Claims | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      Array.from(atob(base64), (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''),
    );
    const claims: unknown = JSON.parse(json);
    return typeof claims === 'object' && claims !== null ? (claims as Claims) : null;
  } catch {
    return null;
  }
}

/**
 * True when the session was raised with an authenticator code less than 12
 * hours ago: aal2, and a totp entry in amr (ADM 2.2 checks 4 and 5). Read from
 * the token without a call; a stale answer here only costs one 401 mfa_required.
 */
export function hasFreshCode(session: Session | null | undefined, now = Date.now()): boolean {
  const claims = session?.access_token ? claimsOf(session.access_token) : null;
  if (!claims || claims.aal !== 'aal2' || !Array.isArray(claims.amr)) return false;
  const totp = claims.amr.find(
    (entry): entry is { method: string; timestamp: number } =>
      typeof entry === 'object' && entry !== null && (entry as { method?: unknown }).method === 'totp',
  );
  if (!totp || typeof totp.timestamp !== 'number') return false;
  return now - totp.timestamp * 1000 < MFA_MAX_AGE_MS;
}
