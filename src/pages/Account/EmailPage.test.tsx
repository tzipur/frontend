import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import EmailPage from './EmailPage';
import { renderPage, t } from '../../test/renderPage';

const mocks = vi.hoisted(() => ({
  requestEmailChange: vi.fn(),
  resendEmailCodes: vi.fn(),
  verifyEmailCode: vi.fn(),
}));
vi.mock('./lib/accountFlow', () => mocks);

const EMAIL = 'parent@example.com';
const NEW_EMAIL = 'new@example.com';
const parent = { isLoggedIn: true, userId: 'u-1', session: { user: { email: 'Parent@Example.com' } } as never };

const open = (auth: object = parent) =>
  renderPage(<EmailPage />, { path: '/account/email', auth, withToaster: true, history: ['/account'] });
const address = () => screen.getByLabelText(t('account.email.new'));
const send = () => fireEvent.click(screen.getByRole('button', { name: t('account.email.send') }));
const currentCode = () => screen.getByLabelText(`${t('account.email.currentCode')} ${EMAIL}`);
const newCode = () => screen.getByLabelText(`${t('account.email.newCode')} ${NEW_EMAIL}`);
const confirm = () => fireEvent.click(screen.getByRole('button', { name: t('account.email.confirm') }));

async function toCodes() {
  open();
  fireEvent.change(address(), { target: { value: NEW_EMAIL } });
  send();
  await screen.findByText(t('account.email.codesSent'));
}

describe('Change email (11)', () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.requestEmailChange.mockResolvedValue({ ok: true, emailExists: false });
    mocks.resendEmailCodes.mockResolvedValue({ ok: true, emailExists: false });
    mocks.verifyEmailCode.mockResolvedValue(null);
  });

  it('sends an account with no email back to 08', () => {
    open({ isLoggedIn: true, userId: 'u-2', session: { user: {} } });
    expect(screen.getByTestId('location')).toHaveTextContent('/account');
  });

  it('shows the current address on step 1', () => {
    open();
    expect(screen.getByText(EMAIL)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: t('account.email.progress', { n: 1 }) })).toBeInTheDocument();
  });

  it.each([
    ['dana@', 'register.errors.E10'],
    [' PARENT@example.com ', 'account.errors.E93'],
  ])('refuses %s before sending', (typed, key) => {
    open();
    fireEvent.change(address(), { target: { value: typed } });
    send();
    expect(screen.getByRole('alert')).toHaveTextContent(t(key));
    expect(address()).toHaveFocus();
    expect(mocks.requestEmailChange).not.toHaveBeenCalled();
  });

  it('asks for both codes, then changes the address and goes back to 08', async () => {
    await toCodes();
    expect(mocks.requestEmailChange).toHaveBeenCalledWith(NEW_EMAIL);
    expect(screen.getByRole('list', { name: t('account.email.progress', { n: 2 }) })).toBeInTheDocument();
    fireEvent.change(currentCode(), { target: { value: '111111' } });
    fireEvent.change(newCode(), { target: { value: '222222' } });
    confirm();
    await screen.findByText(t('account.email.changed'));
    expect(mocks.verifyEmailCode).toHaveBeenNthCalledWith(1, EMAIL, '111111');
    expect(mocks.verifyEmailCode).toHaveBeenNthCalledWith(2, NEW_EMAIL, '222222', { last: true });
    // The toast can show before the router's (low-priority) page change lands.
    expect(await screen.findByTestId('location')).toHaveTextContent('/account');
  });

  it('clears a wrong new code, keeping the current one verified', async () => {
    mocks.verifyEmailCode.mockResolvedValueOnce(null).mockResolvedValueOnce('E20');
    await toCodes();
    fireEvent.change(currentCode(), { target: { value: '111111' } });
    fireEvent.change(newCode(), { target: { value: '999999' } });
    confirm();
    expect(await screen.findByText(t('register.errors.E20'))).toBeInTheDocument();
    expect(newCode()).toHaveValue('');
    expect(currentCode()).toBeDisabled();
    expect(screen.getByText(t('account.email.verified'))).toBeInTheDocument();

    fireEvent.change(newCode(), { target: { value: '222222' } });
    confirm();
    await screen.findByText(t('account.email.changed'));
    expect(mocks.verifyEmailCode).toHaveBeenCalledTimes(3);
  });

  it('goes back to step 1 with the address kept', async () => {
    await toCodes();
    fireEvent.click(screen.getByRole('button', { name: t('account.email.changeAddress') }));
    expect(await screen.findByLabelText(t('account.email.new'))).toHaveValue(NEW_EMAIL);
  });

  it('offers a resend after a minute, with the E-94 hint', async () => {
    vi.useFakeTimers();
    open();
    fireEvent.change(address(), { target: { value: NEW_EMAIL } });
    send();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByRole('timer')).toHaveTextContent(t('register.errors.E21', { n: 60 }));
    expect(screen.queryByText(t('account.errors.E94'))).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(61_000));
    expect(screen.getByText(t('account.errors.E94'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('account.email.resend') }));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(mocks.resendEmailCodes).toHaveBeenCalledWith(NEW_EMAIL, false, expect.any(Function));
    expect(screen.getByRole('timer')).toBeInTheDocument();
  });

  it('says E-12 when Supabase limits the emails', async () => {
    mocks.requestEmailChange.mockResolvedValue({ ok: false, error: 'E12' });
    open();
    fireEvent.change(address(), { target: { value: NEW_EMAIL } });
    send();
    expect(await screen.findByText(t('register.errors.E12'))).toBeInTheDocument();
    expect(screen.queryByText(t('account.email.codesSent'))).not.toBeInTheDocument();
  });
});
