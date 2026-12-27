import { vi } from 'vitest';

// Stands in for src/lib/supabase in every test (see setup.ts), so no test
// reaches the network. Each auth call is a vi.fn with a harmless default;
// tests override what they need with vi.mocked(supabase.auth.x).
export const isOffline = false;

const ok = <T,>(data: T) => Promise.resolve({ data, error: null });

export const supabase = {
  auth: {
    getSession: vi.fn(),
    signInAnonymously: vi.fn(),
    signInWithPassword: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
    verifyOtp: vi.fn(),
    resend: vi.fn(),
    refreshSession: vi.fn(),
    setSession: vi.fn(),
    signOut: vi.fn(),
    onAuthStateChange: vi.fn(),
    getUser: vi.fn(),
    admin: { signOut: vi.fn() },
  },
};

/** The memory-only client a recovery code signs in (lib/recoverySession). Every new one is this object. */
export const recovery = {
  auth: {
    getSession: vi.fn(),
    verifyOtp: vi.fn(),
    updateUser: vi.fn(),
    signOut: vi.fn(),
    stopAutoRefresh: vi.fn(),
  },
};

export const createRecoveryClient = vi.fn(() => recovery);

export function resetSupabaseMock() {
  const a = supabase.auth;
  a.getSession.mockReset().mockImplementation(() => ok({ session: null }));
  a.signInAnonymously.mockReset().mockImplementation(() => ok({ session: null, user: null }));
  a.signInWithPassword.mockReset().mockImplementation(() => ok({ session: null, user: null }));
  a.resetPasswordForEmail.mockReset().mockImplementation(() => ok({}));
  a.updateUser.mockReset().mockImplementation(() => ok({ user: null }));
  a.verifyOtp.mockReset().mockImplementation(() => ok({ session: null, user: null }));
  a.resend.mockReset().mockImplementation(() => ok({}));
  a.refreshSession.mockReset().mockImplementation(() => ok({ session: null, user: null }));
  a.setSession.mockReset().mockImplementation(() => ok({ session: null, user: null }));
  a.signOut.mockReset().mockImplementation(() => Promise.resolve({ error: null }));
  a.onAuthStateChange.mockReset().mockImplementation(() => ({
    data: { subscription: { unsubscribe: () => {} } },
  }));
  a.getUser.mockReset().mockImplementation(() => ok({ user: null }));
  a.admin.signOut.mockReset().mockImplementation(() => Promise.resolve({ data: null, error: null }));

  const r = recovery.auth;
  r.getSession.mockReset().mockImplementation(() => ok({ session: null }));
  r.verifyOtp.mockReset().mockImplementation(() => ok({ session: null, user: null }));
  r.updateUser.mockReset().mockImplementation(() => ok({ user: null }));
  r.signOut.mockReset().mockImplementation(() => Promise.resolve({ error: null }));
  r.stopAutoRefresh.mockReset().mockImplementation(() => Promise.resolve());
  createRecoveryClient.mockClear();
}
