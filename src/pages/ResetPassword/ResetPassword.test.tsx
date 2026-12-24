import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { useNavigate } from 'react-router-dom';
import ResetPasswordPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { supabase } from '../../test/supabaseMock';
import type * as SignInFlow from '../Login/lib/signInFlow';
import { loadScorer } from '../Register/lib/passwordStrength';

const flow = vi.hoisted(() => ({
  sendRecoveryCode: vi.fn<typeof SignInFlow.sendRecoveryCode>(),
  verifyRecoveryCode: vi.fn<typeof SignInFlow.verifyRecoveryCode>(),
  setNewPassword: vi.fn<typeof SignInFlow.setNewPassword>(),
  signOutOthers: vi.fn<typeof SignInFlow.signOutOthers>(),
  finishSignIn: vi.fn<typeof SignInFlow.finishSignIn>(),
}));
vi.mock('../Login/lib/signInFlow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../Login/lib/signInFlow')>()),
  ...flow,
}));

const EMAIL = 'dana@example.com';
const PASSWORD = 'Bird!Tree7Lamp';

function BackButton() {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>browser-back</button>;
}

async function renderReset(options: Parameters<typeof renderPage>[1] = {}) {
  const view = renderPage(
    <>
      <ResetPasswordPage />
      <BackButton />
    </>,
    { path: '/reset-password', withToaster: true, history: ['/login'], ...options },
  );
  await act(async () => {});
  return view;
}

const heading = (key: string) => screen.getByRole('heading', { name: t(key) });
const progress = (n: number) => screen.getByRole('list', { name: t('signin.reset.progress.label', { n }) });
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => act(async () => void fireEvent.click(button(name)));
const location = () => screen.getByTestId('location');

async function sendCode(email = EMAIL) {
  fireEvent.change(screen.getByLabelText(t('signin.login.email')), { target: { value: email } });
  await press(t('signin.reset.send'));
}

async function typeCode(code = '123456') {
  fireEvent.change(screen.getByLabelText(t('register.step2.code')), { target: { value: code } });
  await act(async () => {});
}

async function savePassword(password = PASSWORD) {
  fireEvent.change(screen.getByLabelText(t('signin.reset.password')), { target: { value: password } });
  await press(t('signin.reset.save'));
}

async function renderAtStep3() {
  await renderReset();
  await sendCode();
  await typeCode();
}

describe('Forgot password (04a–04c)', () => {
  beforeEach(async () => {
    await loadScorer();
    flow.sendRecoveryCode.mockReset().mockResolvedValue(null);
    flow.verifyRecoveryCode.mockReset().mockResolvedValue(null);
    flow.setNewPassword.mockReset().mockResolvedValue(null);
    flow.signOutOthers.mockReset().mockResolvedValue(true);
    flow.finishSignIn.mockReset().mockResolvedValue({ kind: 'registered', movedStoryId: null, moveError: null });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('04a: email', () => {
    it('asks for the address, with the email filled in from Login', async () => {
      await renderReset({ state: { email: EMAIL } });
      expect(heading('signin.reset.title')).toBeInTheDocument();
      expect(screen.getByText(t('signin.reset.subtitle'))).toBeInTheDocument();
      expect(screen.getByLabelText(t('signin.login.email'))).toHaveValue(EMAIL);
      expect(progress(1)).toBeInTheDocument();
    });

    it('checks the address before sending (E-11)', async () => {
      await renderReset();
      await sendCode('dana@example');
      expect(screen.getByRole('alert')).toHaveTextContent(t('signin.errors.E11'));
      expect(flow.sendRecoveryCode).not.toHaveBeenCalled();
    });

    it('sends the code to the normalized address and moves on', async () => {
      await renderReset();
      await sendCode(' Dana@Example.com ');
      expect(flow.sendRecoveryCode).toHaveBeenCalledWith(EMAIL, expect.any(Function));
      expect(heading('signin.reset.codeTitle')).toBeInTheDocument();
      expect(screen.getByText(t('signin.reset.codeSent'))).toBeInTheDocument();
      expect(progress(2)).toBeInTheDocument();
    });

    it('moves on to 04b even when this address was asked too often (SEC-33)', async () => {
      flow.sendRecoveryCode.mockResolvedValue('rate_limited');
      await renderReset();
      await sendCode();
      expect(heading('signin.reset.codeTitle')).toBeInTheDocument();
    });

    it('stays on 04a with a toast for other failures', async () => {
      flow.sendRecoveryCode.mockResolvedValue('E00');
      await renderReset();
      await sendCode();
      expect(await screen.findByText(t('register.errors.E00'))).toBeInTheDocument();
      expect(heading('signin.reset.title')).toBeInTheDocument();
    });
  });

  describe('04b: code', () => {
    it('shows neither the address nor the login hint, even after the countdown (no E-13)', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      await renderReset();
      await sendCode();
      act(() => void vi.advanceTimersByTime(60_000));
      expect(button(t('register.step2.resend'))).toBeEnabled();
      expect(screen.queryByText(EMAIL)).not.toBeInTheDocument();
      expect(screen.queryByText(t('register.errors.E13'), { exact: false })).not.toBeInTheDocument();
    });

    it('resends by asking 4.2 again', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      await renderReset();
      await sendCode();
      act(() => void vi.advanceTimersByTime(60_000));
      await press(t('register.step2.resend'));
      expect(flow.sendRecoveryCode).toHaveBeenCalledTimes(2);
      expect(screen.getByText(t('register.step2.resent'))).toBeInTheDocument();
    });

    it('restarts the countdown when asked too soon (E-21)', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      await renderReset();
      await sendCode();
      act(() => void vi.advanceTimersByTime(60_000));
      flow.sendRecoveryCode.mockResolvedValue('rate_limited');
      await press(t('register.step2.resend'));
      expect(screen.getByRole('timer')).toHaveTextContent(t('register.errors.E21', { n: 60 }));
    });

    it('goes back to 04a with the email kept', async () => {
      await renderReset();
      await sendCode();
      await press('browser-back');
      expect(heading('signin.reset.title')).toBeInTheDocument();
      expect(screen.getByLabelText(t('signin.login.email'))).toHaveValue(EMAIL);
    });

    it('does not send again for the same address after going back', async () => {
      await renderReset();
      await sendCode();
      await press('browser-back');
      await press(t('signin.reset.send'));
      expect(flow.sendRecoveryCode).toHaveBeenCalledOnce();
      expect(heading('signin.reset.codeTitle')).toBeInTheDocument();
    });

    it('shows a refused code in place (E-20)', async () => {
      flow.verifyRecoveryCode.mockResolvedValue('E20');
      await renderReset();
      await sendCode();
      await typeCode();
      expect(screen.getByRole('alert')).toHaveTextContent(t('register.errors.E20'));
    });

    it('moves to 04c with a correct code', async () => {
      await renderAtStep3();
      expect(flow.verifyRecoveryCode).toHaveBeenCalledWith(EMAIL, '123456', { afterLostResponse: false });
      expect(heading('signin.reset.passwordTitle')).toBeInTheDocument();
      expect(progress(3)).toBeInTheDocument();
    });
  });

  describe('04c: new password', () => {
    it('signs other devices out by default', async () => {
      await renderAtStep3();
      expect(screen.getByRole('checkbox', { name: t('signin.reset.signOutOthers') })).toBeChecked();
    });

    it('checks the rules before saving', async () => {
      await renderAtStep3();
      await savePassword('short');
      expect(screen.getByRole('alert')).toHaveTextContent(t('register.errors.E30'));
      expect(flow.setNewPassword).not.toHaveBeenCalled();
    });

    it('saves, signs the other devices out and opens the main page', async () => {
      await renderAtStep3();
      await savePassword();
      expect(flow.setNewPassword).toHaveBeenCalledWith(PASSWORD);
      expect(flow.signOutOthers).toHaveBeenCalledOnce();
      expect(location()).toHaveTextContent(/^\/$/);
      expect(await screen.findByText(t('signin.toast.reset'))).toBeInTheDocument();
    });

    it('leaves other devices signed in when unchecked', async () => {
      await renderAtStep3();
      fireEvent.click(screen.getByRole('checkbox', { name: t('signin.reset.signOutOthers') }));
      await savePassword();
      expect(flow.signOutOthers).not.toHaveBeenCalled();
    });

    it('still finishes when other devices could not be signed out (E-33)', async () => {
      flow.signOutOthers.mockResolvedValue(false);
      await renderAtStep3();
      await savePassword();
      expect(location()).toHaveTextContent(/^\/$/);
      expect(await screen.findByText(t('signin.errors.E33'))).toBeInTheDocument();
    });

    it('shows the same password in place (E-32)', async () => {
      flow.setNewPassword.mockResolvedValue('SIGN_E32');
      await renderAtStep3();
      await savePassword();
      expect(screen.getByRole('alert')).toHaveTextContent(t('signin.errors.E32'));
      expect(heading('signin.reset.passwordTitle')).toBeInTheDocument();
    });

    it('saves only once when the account check needs a retry', async () => {
      flow.finishSignIn.mockResolvedValueOnce({ kind: 'failed', error: 'E02' });
      await renderAtStep3();
      await savePassword();
      expect(await screen.findByText(t('register.errors.E02'))).toBeInTheDocument();
      await press(t('register.retry'));
      expect(flow.setNewPassword).toHaveBeenCalledOnce();
      expect(location()).toHaveTextContent(/^\/$/);
    });

    it('starts over from 04a when the session is lost (E-05)', async () => {
      flow.setNewPassword.mockResolvedValue('E05');
      await renderAtStep3();
      await savePassword();
      expect(heading('signin.reset.title')).toBeInTheDocument();
      expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(await screen.findByText(t('register.errors.E05'))).toBeInTheDocument();
    });

    it('opens the main page on back, signed in by the code (SIGN-TBD7)', async () => {
      await renderAtStep3();
      await press('browser-back');
      expect(location()).toHaveTextContent(/^\/$/);
      expect(flow.setNewPassword).not.toHaveBeenCalled();
      expect(screen.queryByText(t('signin.toast.reset'))).not.toBeInTheDocument();
    });
  });

  it('sends a parent who is already signed in to the main page', async () => {
    await renderReset({ auth: { isLoggedIn: true } });
    expect(location()).toHaveTextContent(/^\/$/);
  });
});
