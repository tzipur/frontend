import { afterEach, describe, expect, it, vi } from 'vitest';
import { classify } from './admin';

describe('classify (ADM 3.5)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends a missing or old code to 37 and any other 401 to Login', () => {
    expect(classify('page', 401, 'mfa_required', false)).toEqual({ kind: 'mfa' });
    expect(classify('target', 401, 'Not authenticated', false)).toEqual({ kind: 'lost' });
  });

  it('reads 404 by what was asked for', () => {
    expect(classify('page', 404, 'not_found', false)).toEqual({ kind: 'not_admin' });
    expect(classify('target', 404, 'not_found', false)).toEqual({ kind: 'error', id: 'ADM_E97', status: 404 });
  });

  it('maps the other answers to their toasts', () => {
    expect(classify('target', 409, 'deletion_in_progress', false)).toMatchObject({ id: 'ADM_E97' });
    expect(classify('target', 403, 'protected_account', false)).toMatchObject({ id: 'ADM_E98' });
    expect(classify('target', 422, 'email_mismatch', false)).toMatchObject({ id: 'E02' });
    expect(classify('page', 400, 'bad date', false)).toMatchObject({ id: 'E02' });
    expect(classify('page', 429, null, false)).toMatchObject({ id: 'E03' });
    expect(classify('target', 502, 'auth_admin_failed', false)).toMatchObject({ id: 'ADM_E99' });
    expect(classify('page', 500, null, false)).toMatchObject({ id: 'ADM_E99' });
  });

  it('tells a timeout and being offline from a lost answer', () => {
    expect(classify('page', undefined, null, true)).toEqual({ kind: 'error', id: 'E01' });
    vi.stubGlobal('navigator', { ...navigator, onLine: false });
    expect(classify('page', undefined, null, false)).toEqual({ kind: 'error', id: 'E00' });
    vi.stubGlobal('navigator', { ...navigator, onLine: true });
    expect(classify('page', undefined, null, false)).toMatchObject({ id: 'ADM_E99' });
  });
});
