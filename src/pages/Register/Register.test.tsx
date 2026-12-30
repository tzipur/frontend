import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { useNavigate } from 'react-router-dom';
import RegisterPage from '.';
import { renderPage, t } from '../../test/renderPage';
import { supabase } from '../../test/supabaseMock';
import { defaultChildRules } from '../../lib/children';
import { deviceStore } from '../../lib/deviceStore';
import { TERMS_VERSION, type RegistrationResult } from '../../api/registration';
import type * as AuthFlow from './lib/authFlow';
import { loadScorer } from './lib/passwordStrength';
import { pingServer } from '../../api/api';

const flow = vi.hoisted(() => ({
  sendCode: vi.fn<typeof AuthFlow.sendCode>(),
  verifyCode: vi.fn<typeof AuthFlow.verifyCode>(),
  resendCode: vi.fn<typeof AuthFlow.resendCode>(),
  setPassword: vi.fn<typeof AuthFlow.setPassword>(),
  registerAccount: vi.fn<typeof AuthFlow.registerAccount>(),
  saveChildren: vi.fn<typeof AuthFlow.saveChildren>(),
  startAnonymousSession: vi.fn<typeof AuthFlow.startAnonymousSession>(),
}));
vi.mock('./lib/authFlow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/authFlow')>()),
  ...flow,
}));

const requests = vi.hoisted(() => ({ listChildren: vi.fn(), getMe: vi.fn(), moveGuestStory: vi.fn() }));
vi.mock('../../api/registration', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/registration')>()),
  registrationRequests: requests,
}));

const EMAIL = 'dana@example.com';
const CONSENT = { terms_version: TERMS_VERSION, marketing_opt_in: false };
const REGISTERED: RegistrationResult = { user_id: 'u-1', is_registered: true, saved_story_id: null };

/** The browser's back button, which the page itself doesn't have. */
function BackButton() {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>browser-back</button>;
}

const signedInAs = (user: Record<string, unknown>) =>
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user } }, error: null });
const verifiedUser = () => signedInAs({ id: 'u-1', is_anonymous: false, email: EMAIL });

async function renderRegister({ history = ['/welcome'] } = {}) {
  const view = renderPage(
    <>
      <RegisterPage />
      <BackButton />
    </>,
    { path: '/register', withToaster: true, history },
  );
  await act(async () => {});
  return view;
}

const heading = (key: string) => screen.getByRole('heading', { name: t(key) });
const progress = (n: number) => screen.getByRole('list', { name: t('register.progress.label', { n }) });
const emailInput = () => screen.queryByLabelText(t('register.step1.email'));
/** The text of a key, without the tags that mark its links. */
const plain = (key: string) => t(key).replace(/<\/?\w+>/g, '');
/** The text of one tagged link in a key, e.g. <terms>…</terms>. */
const linkText = (key: string, tag: string) => new RegExp(`<${tag}>(.*?)</${tag}>`).exec(t(key))![1];
const terms = () => screen.getByRole('checkbox', { name: plain('register.step1.terms') });
const termsLink = (tag: 'terms' | 'privacy') => screen.getByRole('link', { name: linkText('register.step1.terms', tag) });
const sheet = () => screen.queryByRole('dialog', { name: t('legal.title') });
const marketing = () => screen.getByRole('checkbox', { name: t('register.step1.marketing') });
const button = (key: string) => screen.getByRole('button', { name: t(key) });
const press = (key: string) => act(async () => void fireEvent.click(button(key)));
const location = () => screen.getByTestId('location');
const toast = (id: string) => screen.findByText(t(`register.errors.${id}`));

async function sendCode(email = EMAIL) {
  fireEvent.change(emailInput()!, { target: { value: email } });
  if (!(terms() as HTMLInputElement).checked) fireEvent.click(terms());
  await press('register.step1.submit');
}

async function typeCode(code = '123456') {
  fireEvent.change(screen.getByLabelText(t('register.step2.code')), { target: { value: code } });
  await act(async () => {});
}

const PASSWORD = 'Bird!Tree7Lamp';

async function typePassword(password = PASSWORD) {
  fireEvent.change(screen.getByLabelText(t('register.step3.password')), { target: { value: password } });
  await press('register.step3.submit');
}

/** A verified email without a password: resuming lands on step 3. */
async function renderAtStep3() {
  verifiedUser();
  deviceStore.setConsent(CONSENT);
  flow.registerAccount.mockResolvedValueOnce({ ok: false, error: 'password_required' });
  const view = await renderRegister();
  expect(heading('register.step3.title')).toBeInTheDocument();
  // The real strength checker, loaded up front so submitting needn't wait for the download.
  await act(() => loadScorer());
  return view;
}

describe('Register', () => {
  beforeEach(() => {
    for (const mock of Object.values(flow)) mock.mockReset();
    flow.sendCode.mockResolvedValue({ ok: true, emailExists: false });
    flow.verifyCode.mockResolvedValue(null);
    flow.setPassword.mockResolvedValue(null);
    flow.registerAccount.mockResolvedValue({ ok: true, data: REGISTERED });
    requests.listChildren.mockReset().mockResolvedValue({ children: [], rules: defaultChildRules(), avatar_ids: ['lion'] });
    requests.getMe.mockReset().mockResolvedValue({ user_id: 'u-1', is_registered: false, type: null });
    requests.moveGuestStory.mockReset().mockResolvedValue(null);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('resuming (REG 2.3)', () => {
    it('shows a spinner until the session is known', async () => {
      let answer: (value: unknown) => void = () => {};
      supabase.auth.getSession.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      renderPage(<RegisterPage />, { path: '/register' });
      expect(screen.getByRole('status')).toHaveTextContent(t('register.loading'));
      await act(async () => answer({ data: { session: null }, error: null }));
      expect(screen.queryByRole('status')).toBeNull();
    });

    it('starts at step 1 without a session', async () => {
      await renderRegister();
      expect(heading('register.step1.title')).toHaveFocus();
      expect(progress(1)).toBeInTheDocument();
      expect(emailInput()).toHaveValue('');
      expect(flow.registerAccount).not.toHaveBeenCalled();
    });

    it('starts at step 1 when the session cannot be read', async () => {
      supabase.auth.getSession.mockRejectedValue(new Error('storage'));
      await renderRegister();
      expect(heading('register.step1.title')).toBeInTheDocument();
    });

    it('fills in the address a guest already asked a code for', async () => {
      signedInAs({ id: 'g-1', is_anonymous: true, new_email: EMAIL });
      await renderRegister();
      expect(emailInput()).toHaveValue(EMAIL);
    });

    it('records a verified account with the stored consent and moves to the children', async () => {
      verifiedUser();
      deviceStore.setConsent({ terms_version: TERMS_VERSION, marketing_opt_in: true });
      await renderRegister();
      expect(flow.registerAccount).toHaveBeenCalledExactlyOnceWith({ terms_version: TERMS_VERSION, marketing_opt_in: true });
      expect(heading('register.step4.title')).toBeInTheDocument();
      expect(progress(4)).toBeInTheDocument();
    });

    it('signs in and sends home someone who already finished registering', async () => {
      verifiedUser();
      requests.getMe.mockResolvedValue({ user_id: 'u-1', is_registered: true, type: 'parent' });
      await renderRegister();
      expect(location()).toHaveTextContent(/^\/$/);
      expect(flow.registerAccount).not.toHaveBeenCalled();
      expect(sessionStorage.getItem('active_user_id')).toBe('u-1');
      expect(deviceStore.isKnownUser()).toBe(true);
    });

    it('asks only for the consent when the account has none to record', async () => {
      verifiedUser();
      sessionStorage.setItem('guest_mode', 'true');
      await renderRegister();
      expect(heading('register.step1.consentTitle')).toBeInTheDocument();
      expect(emailInput()).toBeNull();
      fireEvent.click(terms());
      fireEvent.click(marketing());
      await press('register.step1.consentSubmit');
      expect(flow.registerAccount).toHaveBeenCalledExactlyOnceWith({ terms_version: TERMS_VERSION, marketing_opt_in: true });
      expect(heading('register.step4.title')).toBeInTheDocument();
      expect(sessionStorage.getItem('guest_mode')).toBeNull();
      expect(sessionStorage.getItem('active_user_id')).toBe('u-1');
    });

    it('keeps the consent screen when too many attempts were made', async () => {
      verifiedUser();
      flow.registerAccount.mockResolvedValue({ ok: false, error: 'E03' });
      await renderRegister();
      fireEvent.click(terms());
      await press('register.step1.consentSubmit');
      expect(await toast('E03')).toBeInTheDocument();
      expect(heading('register.step1.consentTitle')).toBeInTheDocument();
      expect(button('register.step1.consentSubmit')).toBeDisabled();
    });
  });

  describe('step 1: email', () => {
    it('checks the address and the terms before sending anything', async () => {
      await renderRegister();
      fireEvent.change(emailInput()!, { target: { value: 'dana@example' } });
      await press('register.step1.submit');
      expect(emailInput()).toHaveAccessibleDescription(t('register.errors.E10'));
      expect(emailInput()).toHaveFocus();
      expect(terms()).toHaveAccessibleDescription(t('register.errors.E11'));
      expect(flow.sendCode).not.toHaveBeenCalled();
    });

    it('focuses the terms when only they are missing', async () => {
      await renderRegister();
      fireEvent.change(emailInput()!, { target: { value: EMAIL } });
      await press('register.step1.submit');
      expect(terms()).toHaveFocus();
      expect(emailInput()).not.toHaveAttribute('aria-invalid');
    });

    it('sends the code to the cleaned address, keeps the consent and moves to step 2', async () => {
      await renderRegister();
      fireEvent.click(marketing());
      await sendCode('  Dana@Example.COM ');
      expect(flow.sendCode).toHaveBeenCalledExactlyOnceWith(EMAIL, expect.any(Function));
      expect(deviceStore.getConsent()).toEqual({ terms_version: TERMS_VERSION, marketing_opt_in: true });
      expect(heading('register.step2.title')).toHaveFocus();
      expect(screen.getByText(EMAIL)).toBeInTheDocument();
      expect(progress(2)).toBeInTheDocument();
    });

    it('stays on step 1 when the code is not sent', async () => {
      flow.sendCode.mockResolvedValue({ ok: false, error: 'E12' });
      await renderRegister();
      await sendCode();
      expect(await toast('E12')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: t('register.retry') })).toBeNull();
      expect(heading('register.step1.title')).toBeInTheDocument();
      expect(deviceStore.getConsent()).toBeNull();
    });

    it('offers a retry for a slow connection', async () => {
      flow.sendCode.mockResolvedValueOnce({ ok: false, error: 'E01' });
      await renderRegister();
      await sendCode();
      expect(await toast('E01')).toBeInTheDocument();
      await press('register.retry');
      expect(flow.sendCode).toHaveBeenCalledTimes(2);
      expect(heading('register.step2.title')).toBeInTheDocument();
    });

    it('disables sending after too many attempts', async () => {
      flow.sendCode.mockResolvedValue({ ok: false, error: 'E03' });
      await renderRegister();
      await sendCode();
      expect(await toast('E03')).toBeInTheDocument();
      expect(button('register.step1.submit')).toBeDisabled();
    });

    it('opens the terms in a sheet, and the step keeps its state (REG 3.1.1)', async () => {
      await renderRegister();
      fireEvent.change(emailInput()!, { target: { value: EMAIL } });
      fireEvent.click(marketing());
      expect(termsLink('terms')).toHaveAttribute('href', '/terms');
      fireEvent.click(termsLink('terms'));
      expect(sheet()).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: t('legal.terms.title') })).toHaveFocus();
      expect(terms()).not.toBeChecked();
      expect(screen.queryByTestId('location')).toBeNull();
      fireEvent.click(button('legal.close'));
      expect(sheet()).toBeNull();
      expect(termsLink('terms')).toHaveFocus();
      expect(emailInput()).toHaveValue(EMAIL);
      expect(marketing()).toBeChecked();
    });

    it('opens the sheet at the privacy policy; Escape closes it', async () => {
      await renderRegister();
      fireEvent.click(termsLink('privacy'));
      expect(screen.getByRole('heading', { name: t('legal.privacy.title') })).toHaveFocus();
      fireEvent.keyDown(screen.getByRole('heading', { name: t('legal.privacy.title') }), { key: 'Escape' });
      expect(sheet()).toBeNull();
      expect(termsLink('privacy')).toHaveFocus();
    });

    it('closes the sheet from the backdrop, and keeps Tab inside it', async () => {
      await renderRegister();
      fireEvent.click(termsLink('terms'));
      fireEvent.keyDown(screen.getByRole('heading', { name: t('legal.terms.title') }), { key: 'Tab' });
      expect(button('legal.close')).toHaveFocus();
      fireEvent.keyDown(button('legal.close'), { key: 'Tab' });
      expect(button('legal.close')).toHaveFocus();
      fireEvent.click(screen.getByTestId('terms-backdrop'));
      expect(sheet()).toBeNull();
    });
  });

  describe('step 2: code', () => {
    it('verifies the code for the address and moves to step 3', async () => {
      await renderRegister();
      await sendCode();
      await typeCode();
      expect(flow.verifyCode).toHaveBeenCalledExactlyOnceWith(EMAIL, '123456', { afterLostResponse: false });
      expect(heading('register.step3.title')).toHaveFocus();
      expect(progress(3)).toBeInTheDocument();
    });

    it('tells the next check that the last answer was lost', async () => {
      flow.verifyCode.mockResolvedValueOnce('E01');
      await renderRegister();
      await sendCode();
      await typeCode();
      // The retry button is in the toast, which can draw a moment later.
      expect(await toast('E01')).toBeInTheDocument();
      await press('register.retry');
      expect(flow.verifyCode).toHaveBeenLastCalledWith(EMAIL, '123456', { afterLostResponse: true });
    });

    it('goes back to step 1 with the address and consent, and does not send again for the same address', async () => {
      await renderRegister();
      await sendCode();
      await press('register.step2.wrongEmail');
      expect(heading('register.step1.title')).toBeInTheDocument();
      expect(emailInput()).toHaveValue(EMAIL);
      expect(terms()).toBeChecked();

      await press('register.step1.submit');
      expect(flow.sendCode).toHaveBeenCalledOnce();
      expect(heading('register.step2.title')).toBeInTheDocument();
    });

    it('sends a new code to a different address', async () => {
      await renderRegister();
      await sendCode();
      await press('register.step2.wrongEmail');
      await sendCode('noa@example.com');
      expect(flow.sendCode).toHaveBeenLastCalledWith('noa@example.com', expect.any(Function));
      expect(screen.getByText('noa@example.com')).toBeInTheDocument();
    });

    it('resends with what 4.2 said about the address', async () => {
      flow.sendCode.mockResolvedValue({ ok: true, emailExists: true });
      flow.resendCode.mockResolvedValue({ ok: true, emailExists: false });
      vi.useFakeTimers({ shouldAdvanceTime: true });
      await renderRegister();
      await sendCode();
      act(() => void vi.advanceTimersByTime(60_000));
      await press('register.step2.resend');
      expect(flow.resendCode).toHaveBeenCalledExactlyOnceWith(EMAIL, true, expect.any(Function));
      expect(screen.getByText(t('register.step2.resent'))).toBeInTheDocument();
    });
  });

  describe('step 3: password', () => {
    it('checks the length before calling the server', async () => {
      await renderAtStep3();
      await typePassword('short');
      expect(screen.getByLabelText(t('register.step3.password'))).toHaveAccessibleDescription(
        `${t('register.step3.hint')} ${t('register.errors.E30')}`,
      );
      expect(flow.setPassword).not.toHaveBeenCalled();
    });

    it('refuses a password that meets the rules but is easy to guess', async () => {
      await renderAtStep3();
      await typePassword('Password1!');
      expect(screen.getByText(t('register.step3.strength', { level: t('register.step3.levels.1') }))).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(t('register.errors.E34'));
      expect(flow.setPassword).not.toHaveBeenCalled();
    });

    it('refuses a password built from the email', async () => {
      await renderAtStep3();
      await typePassword('Dana@example.com1');
      expect(screen.getByRole('alert')).toHaveTextContent(t('register.errors.E34'));
      expect(flow.setPassword).not.toHaveBeenCalled();
    });

    it('sets the password, records the account and moves to the children', async () => {
      localStorage.setItem('user_id', 'old-guest');
      sessionStorage.setItem('guest_mode', 'true');
      await renderAtStep3();
      const changed = vi.fn();
      window.addEventListener('auth_changed', changed);
      await typePassword();
      window.removeEventListener('auth_changed', changed);

      expect(flow.setPassword).toHaveBeenCalledExactlyOnceWith(PASSWORD);
      expect(flow.registerAccount).toHaveBeenLastCalledWith(CONSENT);
      expect(heading('register.step4.title')).toBeInTheDocument();
      expect(deviceStore.isKnownUser()).toBe(true);
      expect(deviceStore.getConsent()).toBeNull();
      expect(localStorage.getItem('user_id')).toBe('u-1');
      expect(sessionStorage.getItem('active_user_id')).toBe('u-1');
      expect(sessionStorage.getItem('guest_mode')).toBeNull();
      expect(changed).toHaveBeenCalled();
    });

    it('shows a rejected password in place', async () => {
      flow.setPassword.mockResolvedValue('E31');
      await renderAtStep3();
      await typePassword();
      expect(screen.getByRole('alert')).toHaveTextContent(t('register.errors.E31'));
      expect(flow.registerAccount).toHaveBeenCalledOnce();
    });

    it('retries only the recording after E-22', async () => {
      await renderAtStep3();
      flow.registerAccount.mockResolvedValueOnce({ ok: false, error: 'E22' });
      await typePassword();
      expect(heading('register.step3.retryTitle')).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(t('register.errors.E22'));
      expect(screen.queryByLabelText(t('register.step3.password'))).toBeNull();

      await press('register.retry');
      expect(flow.setPassword).toHaveBeenCalledOnce();
      expect(flow.registerAccount).toHaveBeenCalledTimes(3);
      expect(heading('register.step4.title')).toBeInTheDocument();
    });

    it('reports when the server still wants a password after it was set', async () => {
      await renderAtStep3();
      flow.registerAccount.mockResolvedValueOnce({ ok: false, error: 'password_required' });
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      await typePassword();
      expect(await toast('E02')).toBeInTheDocument();
      expect(heading('register.step3.title')).toBeInTheDocument();
    });

    it('leaves the screen on back, since the code was used', async () => {
      await renderRegister();
      await sendCode();
      await typeCode();
      await press('browser-back');
      expect(location()).toHaveTextContent('/welcome');
    });
  });

  describe('step 4: children', () => {
    it('goes home with the welcome toast', async () => {
      verifiedUser();
      deviceStore.setConsent(CONSENT);
      deviceStore.setChildrenDraft([{ nickname: 'נועה' }]);
      await renderRegister();
      await press('register.step4.skip');
      expect(location()).toHaveTextContent(/^\/$/);
      expect(await screen.findByText(t('register.welcome'))).toBeInTheDocument();
      expect(screen.queryByText(t('register.storySaved'))).toBeNull();
      expect(deviceStore.getChildrenDraft()).toBeNull();
    });

    it('says the guest story was saved', async () => {
      verifiedUser();
      deviceStore.setConsent(CONSENT);
      flow.registerAccount.mockResolvedValue({ ok: true, data: { ...REGISTERED, saved_story_id: 's-1' } });
      await renderRegister();
      await press('register.step4.finish');
      expect(await screen.findByText(t('register.storySaved'))).toBeInTheDocument();
    });

    it('goes home once the children are saved', async () => {
      verifiedUser();
      deviceStore.setConsent(CONSENT);
      flow.saveChildren.mockResolvedValue({ ok: true });
      await renderRegister();
      fireEvent.change(screen.getByLabelText(t('register.child.nickname')), { target: { value: 'נועה' } });
      fireEvent.change(screen.getByLabelText(t('register.child.birthYear')), {
        target: { value: String(defaultChildRules().birth_year_max) },
      });
      await press('register.step4.saveAndFinish');
      expect(flow.saveChildren).toHaveBeenCalledOnce();
      expect(location()).toHaveTextContent(/^\/$/);
      expect(deviceStore.getChildrenDraft()).toBeNull();
    });

    it('saves one child and stays on the step until סיום', async () => {
      verifiedUser();
      deviceStore.setConsent(CONSENT);
      flow.saveChildren.mockResolvedValue({ ok: true });
      await renderRegister();
      fireEvent.change(screen.getByLabelText(t('register.child.nickname')), { target: { value: 'נועה' } });
      fireEvent.change(screen.getByLabelText(t('register.child.birthYear')), {
        target: { value: String(defaultChildRules().birth_year_max) },
      });
      await press('register.step4.saveChild');
      expect(flow.saveChildren).toHaveBeenCalledOnce();
      expect(heading('register.step4.title')).toBeInTheDocument();
      await press('register.step4.finish');
      expect(flow.saveChildren).toHaveBeenCalledOnce();
      expect(location()).toHaveTextContent(/^\/$/);
    });
  });

  describe('waking the server', () => {
    it('pings the backend when the page opens and again at the next step', async () => {
      vi.mocked(pingServer).mockClear();
      await renderRegister();
      const atOpen = vi.mocked(pingServer).mock.calls.length;
      expect(atOpen).toBeGreaterThan(0);
      await sendCode();
      expect(heading('register.step2.title')).toBeInTheDocument();
      expect(vi.mocked(pingServer).mock.calls.length).toBeGreaterThan(atOpen);
    });
  });

  describe('errors', () => {
    it('signs out locally and goes to login when the session is lost (E-05)', async () => {
      verifiedUser();
      deviceStore.setConsent(CONSENT);
      deviceStore.setChildrenDraft([{ nickname: 'נועה' }]);
      localStorage.setItem('user_id', 'u-1');
      sessionStorage.setItem('active_user_id', 'u-1');
      sessionStorage.setItem('guest_mode', 'true');
      flow.registerAccount.mockResolvedValue({ ok: false, error: 'E05' });
      await renderRegister();
      expect(location()).toHaveTextContent('/login');
      expect(supabase.auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' });
      expect(deviceStore.getConsent()).toBeNull();
      expect(deviceStore.getChildrenDraft()).toBeNull();
      expect(localStorage.getItem('user_id')).toBeNull();
      expect(sessionStorage.getItem('active_user_id')).toBeNull();
      expect(sessionStorage.getItem('guest_mode')).toBeNull();
      expect(await toast('E05')).toBeInTheDocument();
    });

    it('still goes to login when the local sign-out fails', async () => {
      verifiedUser();
      deviceStore.setConsent(CONSENT);
      supabase.auth.signOut.mockRejectedValue(new Error('storage'));
      flow.registerAccount.mockResolvedValue({ ok: false, error: 'E05' });
      await renderRegister();
      expect(location()).toHaveTextContent('/login');
    });

    it('asks for a refresh when the app is out of date (E-06)', async () => {
      flow.sendCode.mockResolvedValue({ ok: false, error: 'E06' });
      await renderRegister();
      await sendCode();
      expect(screen.getByRole('alertdialog', { name: t('register.errors.E06') })).toBeInTheDocument();
      expect(button('register.refresh')).toHaveFocus();
    });

    it('shows the offline banner and holds the buttons until the connection is back', async () => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      await renderRegister();
      expect(screen.getByRole('alert')).toHaveTextContent(t('register.errors.E00'));
      expect(button('register.step1.submit')).toBeDisabled();
      act(() => void window.dispatchEvent(new Event('online')));
      expect(screen.queryByText(t('register.errors.E00'))).toBeNull();
      expect(button('register.step1.submit')).toBeEnabled();
    });
  });
});
