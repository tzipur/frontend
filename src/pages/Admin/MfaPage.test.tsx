import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { AuthApiError } from '@supabase/supabase-js';
import MfaPage from './MfaPage';
import { supabase } from '../../lib/supabase';
import { renderPage, t } from '../../test/renderPage';
import { adminSession } from '../../test/adminSession';

const mocks = vi.hoisted(() => ({ logOutAndReload: vi.fn() }));
vi.mock('../../lib/account', () => mocks);

const mfa = vi.mocked(supabase.auth.mfa);
const api = (status: number, code?: string) => new AuthApiError('failed', status, code);
const factor = (id: string, status: 'verified' | 'unverified') => ({
  id,
  status,
  factor_type: 'totp',
  friendly_name: 'Tzipur admin',
  created_at: '',
  updated_at: '',
});

const codeInput = () => screen.getByLabelText(t('admin.mfa.codeLabel'));
const location = () => screen.getByTestId('location');

async function renderMfa(url = '/admin/mfa?next=%2Fadmin%2Ffaults', session = adminSession({ codeAgeHours: null })) {
  const view = renderPage(<MfaPage />, { path: '/admin/mfa', url, auth: { session }, withToaster: true });
  await act(async () => {});
  return view;
}

const typeCode = (code = '123456') => act(async () => void fireEvent.change(codeInput(), { target: { value: code } }));

describe('MfaPage (37, ADM 2.3)', () => {
  beforeEach(() => {
    mocks.logOutAndReload.mockReset().mockResolvedValue(undefined);
  });

  it('sets up the authenticator app on the first sign-in', async () => {
    await renderMfa();
    expect(mfa.enroll).toHaveBeenCalledExactlyOnceWith({ factorType: 'totp', friendlyName: 'Tzipur admin' });
    const qr = screen.getByRole('img', { name: t('admin.mfa.qrAlt') });
    expect(qr.getAttribute('src')).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    expect(screen.getByText('SECRET123')).toBeInTheDocument();
    expect(screen.getByText('staff@example.com')).toBeInTheDocument();
    expect(codeInput()).toHaveFocus();
  });

  it('removes a setup left half done before starting a new one', async () => {
    mfa.listFactors.mockResolvedValue({ data: { all: [factor('old', 'unverified')], totp: [], phone: [] }, error: null } as never);
    await renderMfa();
    expect(mfa.unenroll).toHaveBeenCalledExactlyOnceWith({ factorId: 'old' });
    expect(mfa.enroll).toHaveBeenCalledOnce();
  });

  it('checks the code on the sixth digit and opens the page it was sent from', async () => {
    await renderMfa();
    await typeCode();
    expect(mfa.challenge).toHaveBeenCalledExactlyOnceWith({ factorId: 'factor-new' });
    expect(mfa.verify).toHaveBeenCalledExactlyOnceWith({ factorId: 'factor-new', challengeId: 'challenge-1', code: '123456' });
    expect(location()).toHaveTextContent(/^\/admin\/faults$/);
  });

  it('asks only for the code once the app is set up, and opens the users list by default', async () => {
    mfa.listFactors.mockResolvedValue({ data: { all: [factor('mine', 'verified')], totp: [factor('mine', 'verified')], phone: [] }, error: null } as never);
    await renderMfa('/admin/mfa');
    expect(mfa.enroll).not.toHaveBeenCalled();
    expect(screen.getByText(t('admin.mfa.enterCode'))).toBeInTheDocument();
    expect(codeInput()).toHaveFocus();
    await typeCode();
    expect(mfa.challenge).toHaveBeenCalledWith({ factorId: 'mine' });
    expect(location()).toHaveTextContent(/^\/admin\/users$/);
  });

  it('shows E-95 under the boxes and clears them for a wrong code', async () => {
    mfa.verify.mockResolvedValue({ data: null, error: api(422, 'mfa_verification_failed') } as never);
    await renderMfa();
    await typeCode();
    expect(screen.getByText(t('admin.errors.E95'))).toBeInTheDocument();
    expect(codeInput()).toHaveValue('');
    expect(codeInput()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  });

  it('pauses after too many tries (E-03)', async () => {
    mfa.verify.mockResolvedValue({ data: null, error: api(429, 'over_request_rate_limit') } as never);
    await renderMfa();
    await typeCode();
    expect(await screen.findByText(t('register.errors.E03'))).toBeInTheDocument();
    expect(codeInput()).toBeDisabled();
  });

  it('toasts E-99 with a retry when the check itself fails', async () => {
    mfa.challenge.mockResolvedValueOnce({ data: null, error: api(500) } as never);
    await renderMfa();
    await typeCode();
    expect(await screen.findByText(t('admin.errors.E99'))).toBeInTheDocument();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: t('register.retry') })));
    expect(location()).toHaveTextContent(/^\/admin\/faults$/);
  });

  it('shows E-96 instead of the QR code when the setup fails, with a retry', async () => {
    mfa.enroll.mockResolvedValueOnce({ data: null, error: api(500) } as never);
    await renderMfa();
    expect(screen.getByText(t('admin.errors.E96'))).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: t('admin.mfa.retry') })));
    expect(screen.getByRole('img', { name: t('admin.mfa.qrAlt') })).toBeInTheDocument();
  });

  it('copies the setup key', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await renderMfa();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: t('admin.mfa.copy') })));
    expect(writeText).toHaveBeenCalledWith('SECRET123');
    expect(screen.getByRole('button', { name: t('admin.mfa.copied') })).toBeInTheDocument();
  });

  it('goes straight on with a code that is still fresh', async () => {
    await renderMfa('/admin/mfa?next=%2Fadmin%2Fmetrics', adminSession());
    expect(location()).toHaveTextContent(/^\/admin\/metrics$/);
    expect(mfa.listFactors).not.toHaveBeenCalled();
  });

  it('signs out from the link under the code', async () => {
    await renderMfa();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: t('admin.signOut') })));
    expect(mocks.logOutAndReload).toHaveBeenCalledExactlyOnceWith('/login');
  });
});
