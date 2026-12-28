import { describe, expect, it } from 'vitest';
import { adminTarget, hasFreshCode, isAdminSession, loginFor, mfaFor, MFA_MAX_AGE_MS } from './admin';
import { adminSession, tokenWith } from '../test/adminSession';

describe('isAdminSession', () => {
  it('is true only for a signed-in account with the admin role', () => {
    expect(isAdminSession(adminSession())).toBe(true);
    expect(isAdminSession(adminSession({ role: null }))).toBe(false);
    expect(isAdminSession(adminSession({ role: 'parent' }))).toBe(false);
    expect(isAdminSession(adminSession({ anonymous: true }))).toBe(false);
    expect(isAdminSession(null)).toBe(false);
  });
});

describe('adminTarget', () => {
  it('keeps an admin page', () => {
    expect(adminTarget('/admin/users?q=dana')).toBe('/admin/users?q=dana');
    expect(adminTarget('/admin')).toBe('/admin');
  });

  it('refuses anything else', () => {
    for (const next of [null, '', '/library', '/administrator', '//evil.example/admin', '/admin/..\\x', 'https://evil.example/admin']) {
      expect(adminTarget(next)).toBe('/admin');
    }
  });

  it('builds the Login and 37 addresses with the way back', () => {
    expect(loginFor('/admin/users?page=2')).toBe('/login?next=%2Fadmin%2Fusers%3Fpage%3D2');
    expect(mfaFor('/admin/faults')).toBe('/admin/mfa?next=%2Fadmin%2Ffaults');
  });
});

describe('hasFreshCode', () => {
  it('is true for a code under 12 hours old', () => {
    expect(hasFreshCode(adminSession({ codeAgeHours: 11.9 }))).toBe(true);
  });

  it('is false for an older code, no code, or a token it cannot read', () => {
    expect(hasFreshCode(adminSession({ codeAgeHours: 12.1 }))).toBe(false);
    expect(hasFreshCode(adminSession({ codeAgeHours: null }))).toBe(false);
    const session = adminSession();
    expect(hasFreshCode({ ...session, access_token: 'not-a-token' })).toBe(false);
    expect(hasFreshCode({ ...session, access_token: tokenWith({ aal: 'aal2', amr: 'totp' }) })).toBe(false);
    expect(hasFreshCode(null)).toBe(false);
  });

  it('counts from the totp entry, not the password one', () => {
    const now = Date.now();
    const token = tokenWith({
      aal: 'aal2',
      amr: [
        { method: 'password', timestamp: Math.floor(now / 1000) },
        { method: 'totp', timestamp: Math.floor((now - MFA_MAX_AGE_MS - 60_000) / 1000) },
      ],
    });
    expect(hasFreshCode({ ...adminSession(), access_token: token }, now)).toBe(false);
  });
});
