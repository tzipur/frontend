import type { Session } from '@supabase/supabase-js';

const base64url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A token whose payload says how and when the session was raised. */
export const tokenWith = (claims: Record<string, unknown>) => `header.${base64url(claims)}.signature`;

/**
 * A signed-in session; an admin with a fresh authenticator code unless told
 * otherwise. `passwordMinutesAgo`: when the session last checked the password,
 * which the 30-minute idle sign-out counts from when the device has no clock (ADM 2.3).
 */
export function adminSession({
  role = 'admin' as string | null,
  anonymous = false,
  codeAgeHours = 1 as number | null,
  passwordMinutesAgo = 0,
  email = 'staff@example.com',
} = {}): Session {
  const now = Date.now() / 1000;
  const password = { method: 'password', timestamp: Math.floor(now - passwordMinutesAgo * 60) };
  const claims =
    codeAgeHours === null
      ? { aal: 'aal1', amr: [password] }
      : { aal: 'aal2', amr: [{ method: 'totp', timestamp: Math.floor(now - codeAgeHours * 3600) }, password] };
  return {
    access_token: tokenWith(claims),
    refresh_token: 'refresh',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: 'staff-1',
      email,
      is_anonymous: anonymous,
      app_metadata: role ? { role } : {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-01-01T00:00:00Z',
    },
  } as Session;
}
