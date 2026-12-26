import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { useNavigate } from 'react-router-dom';
import ResetPasswordPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { recovery, supabase } from '../../test/supabaseMock';
import { recoverySession } from '../../lib/recoverySession';
import type * as SignInFlow from '../Login/lib/signInFlow';
import { loadScorer } from '../Register/lib/passwordStrength';

const flow = vi.hoisted(() => ({
  sendRecoveryCode: vi.fn<typeof SignInFlow.sendRecoveryCode>(),
  verifyRecoveryCode: vi.fn<typeof SignInFlow.verifyRecoveryCode>(),
  setNewPassword: vi.fn<typeof SignInFlow.setNewPassword>(),
  adoptRecoverySession: vi.fn<typeof SignInFlow.adoptRecoverySession>(),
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
  const view = await renderReset();
  await sendCode();
  await typeCode();
  return view;
}

describe('Forgot password (04a–04c)', () => {
  beforeEach(async () => {
    await loadScorer();
    flow.sendRecoveryCode.mockReset().mockResolvedValue(null);
    // A correct code leaves its session held, as the real 4.3 does; the hand-over releases it.
    flow.verifyRecoveryCode.mockReset().mockImplementation(async () => {
      recoverySession.client();
      return null;
    });
    flow.setNewPassword.mockReset().mockResolvedValue(null);
    flow.adoptRecoverySession.mockReset().mockImplementation(async () => {
      recoverySession.release();
      return null;
    });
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

    it('saves, signs in, signs the other devices out and opens the main page', async () => {
      await renderAtStep3();
      expect(flow.adoptRecoverySession).not.toHaveBeenCalled();
      await savePassword();
      expect(flow.setNewPassword).toHaveBeenCalledWith(PASSWORD);
      expect(flow.adoptRecoverySession).toHaveBeenCalledOnce();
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
      expect(flow.adoptRecoverySession).toHaveBeenCalledOnce();
      expect(flow.signOutOthers).toHaveBeenCalledOnce();
      expect(location()).toHaveTextContent(/^\/$/);
    });

    it('hands the session over again when that failed, without saving again', async () => {
      flow.adoptRecoverySession.mockResolvedValueOnce('E01');
      await renderAtStep3();
      await savePassword();
      expect(await screen.findByText(t('register.errors.E01'))).toBeInTheDocument();
      expect(flow.finishSignIn).not.toHaveBeenCalled();
      await press(t('register.retry'));
      expect(flow.setNewPassword).toHaveBeenCalledOnce();
      expect(flow.adoptRecoverySession).toHaveBeenCalledTimes(2);
      expect(location()).toHaveTextContent(/^\/$/);
    });

    it('starts over from 04a when the code\'s session is lost, keeping the device\'s own (E-05)', async () => {
      flow.setNewPassword.mockResolvedValue('E05');
      await renderAtStep3();
      await savePassword();
      expect(heading('signin.reset.title')).toBeInTheDocument();
      expect(recovery.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(supabase.auth.signOut).not.toHaveBeenCalled();
      expect(recoverySession.current()).toBeNull();
      expect(await screen.findByText(t('register.errors.E05'))).toBeInTheDocument();
    });

    it('signs the device out when its session is lost after the hand-over (E-05)', async () => {
      flow.finishSignIn.mockResolvedValue({ kind: 'failed', error: 'E05' });
      await renderAtStep3();
      await savePassword();
      expect(heading('signin.reset.title')).toBeInTheDocument();
      expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    });
  });

  describe('leaving 04c (SIGN-TBD7)', () => {
    it('returns to 04a on back, signing nobody in', async () => {
      await renderAtStep3();
      await press('browser-back');
      expect(heading('signin.reset.title')).toBeInTheDocument();
      expect(screen.getByLabelText(t('signin.login.email'))).toHaveValue(EMAIL);
      expect(flow.adoptRecoverySession).not.toHaveBeenCalled();
      expect(flow.finishSignIn).not.toHaveBeenCalled();
      expect(recovery.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(recoverySession.current()).toBeNull();
    });

    it('sends a new code after going back, since the first one is used', async () => {
      await renderAtStep3();
      await press('browser-back');
      await press(t('signin.reset.send'));
      expect(flow.sendRecoveryCode).toHaveBeenCalledTimes(2);
      expect(heading('signin.reset.codeTitle')).toBeInTheDocument();
    });

    it('finishes signing in on back once the password is saved', async () => {
      flow.finishSignIn.mockResolvedValueOnce({ kind: 'failed', error: 'E02' });
      await renderAtStep3();
      await savePassword();
      await press('browser-back');
      expect(flow.finishSignIn).toHaveBeenCalledTimes(2);
      expect(location()).toHaveTextContent(/^\/$/);
      expect(recovery.auth.signOut).not.toHaveBeenCalled();
    });

    it('ends the code\'s session when the page closes before the password is saved', async () => {
      const view = await renderAtStep3();
      view.unmount();
      expect(recovery.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(recoverySession.current()).toBeNull();
    });

    it('keeps the session once it is the device\'s', async () => {
      const view = await renderAtStep3();
      await savePassword();
      view.unmount();
      expect(recovery.auth.signOut).not.toHaveBeenCalled();
    });
  });

  it('sends a parent who is already signed in to the main page', async () => {
    await renderReset({ auth: { isLoggedIn: true } });
    expect(location()).toHaveTextContent(/^\/$/);
  });
});
