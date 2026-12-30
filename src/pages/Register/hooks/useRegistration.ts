import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { withTimeout } from '../../../lib/requestTimeout';
import { deviceStore, type RegConsent } from '../../../lib/deviceStore';
import { fetchMe, markSignedIn, signOutOnDevice } from '../../../lib/account';
import type { NewChild, RegistrationResult } from '../../../api/registration';
import { moveHeldGuestStory } from '../../Login/lib/signInFlow';
import * as flow from '../lib/authFlow';
import { reportError, type AnyErrorId, type ErrorId } from '../lib/errors';
import { notifyError, notifyInfo, notifyWelcome } from '../lib/notify';
import { normalizeEmail } from '../lib/validation';

export type Step = 1 | 2 | 3 | 4;
export type Step3Mode = 'password' | 'retry';
export type RegistrationActions = ReturnType<typeof useRegistration>['actions'];

/** Errors shown in place on the step; every other error is a toast (REG 9.1). */
const IN_PLACE = new Set<ErrorId>(['E10', 'E11', 'E20', 'E21', 'E22', 'E30', 'E31', 'E32', 'E33', 'E34', 'E40', 'E41', 'E42', 'E43', 'E44', 'E46']);
/** Toasts that come with a נסו שוב button (REG 9). */
const RETRYABLE = new Set<ErrorId>(['E01', 'E02', 'E45']);

const stepOf = (state: unknown): Step => {
  const value = (state as { regStep?: unknown } | null)?.regStep;
  return value === 2 || value === 3 || value === 4 ? value : 1;
};

async function currentUser() {
  try {
    const { data } = await withTimeout(supabase.auth.getSession());
    return data.session?.user ?? null;
  } catch {
    return null;
  }
}

/**
 * The registration flow (REG 3.1): which step shows, what it was given, and
 * the calls behind each button. Steps 1→2 push a history entry so back
 * returns to step 1; steps 3 and 4 replace it, so back leaves the screen.
 */
export function useRegistration(getToken: flow.GetToken) {
  const navigate = useNavigate();
  const location = useLocation();

  const [status, setStatus] = useState<'resuming' | 'ready'>('resuming');
  const [step, setStepState] = useState<Step>(1);
  const [consentOnly, setConsentOnly] = useState(false);
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState<RegConsent | null>(() => deviceStore.getConsent());
  const [emailExists, setEmailExists] = useState(false);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [step3Mode, setStep3Mode] = useState<Step3Mode>('password');
  const [savedStoryId, setSavedStoryId] = useState<string | null>(null);
  const [versionDialog, setVersionDialog] = useState(false);

  const stepRef = useRef<Step>(1);
  const mounted = useRef(true);
  const started = useRef(false);
  const lostResponse = useRef(false);
  const passwordSetHere = useRef(false);
  const lastKey = useRef(location.key);

  const setStep = (next: Step) => {
    stepRef.current = next;
    setStepState(next);
  };

  const goTo = (next: Step, replace: boolean) => {
    setStep(next);
    navigate('.', { replace, state: { regStep: next } });
  };

  const finish = (storyId = savedStoryId) => {
    navigate('/', { replace: true });
    notifyWelcome(storyId);
  };

  /** Leaves before the account exists: to the previous screen, or home when there is none. */
  const leave = () => {
    if (location.key === 'default') navigate('/', { replace: true });
    else navigate(-1);
  };

  const sessionLost = () => {
    void signOutOnDevice({ forgetAccount: true, lost: true });
    notifyError('E05');
    navigate('/login', { replace: true });
  };

  /** Shows an error the step doesn't show itself. E-05 signs out; E-06 opens the version dialog. */
  const report = (error: ErrorId, retry?: () => void) => {
    if (error === 'E05') sessionLost();
    else if (error === 'E06') setVersionDialog(true);
    else if (!IN_PLACE.has(error)) notifyError(error, { retry: RETRYABLE.has(error) ? retry : undefined });
  };

  /**
   * SIGN 2.2 step 7: a parent who signed in before finishing registration may
   * hold a guest token; the guest story moves now that 4.6 succeeded.
   */
  const moveGuestStory = async () => {
    const moved = await moveHeldGuestStory();
    if (moved.movedStoryId && mounted.current) setSavedStoryId(moved.movedStoryId);
    if (moved.error) reportMove(moved.error);
  };
  const reportMove = (error: AnyErrorId) => {
    if (error === 'SIGN_E40') notifyError(error, { retry: () => void moveGuestStory() });
    else notifyError(error);
  };

  /** What a recorded account changes on this device (REG 4.6 case 1, SIGN). */
  const completeRegistration = (data: RegistrationResult) => {
    deviceStore.clearConsent();
    if (typeof data.user_id === 'string' && data.user_id) markSignedIn(data.user_id);
    else deviceStore.setKnownUser();
    setSavedStoryId(typeof data.saved_story_id === 'string' ? data.saved_story_id : null);
    void moveGuestStory();
  };

  /** Branches on 4.6 as REG 2.3 and 3.1.3 say. Returns an error for the caller to report. */
  const afterRegister = (outcome: flow.RegisterOutcome): ErrorId | null => {
    if (outcome.ok) {
      completeRegistration(outcome.data);
      setStep3Mode('password');
      goTo(4, true);
      return null;
    }
    const { error } = outcome;
    if (error === 'E05') return error;
    if (error === 'password_required') {
      setStep3Mode('password');
      if (stepRef.current !== 3) goTo(3, true);
      if (!passwordSetHere.current) return null;
      // From step 3 it means 4.5 didn't take effect.
      reportError('E02', 409);
      return 'E02';
    }
    // Consent-only mode stays put; its button is disabled for a while (E-03).
    if (error === 'E03' && consentOnly && stepRef.current === 1) return error;
    // The password may already be set, so it isn't asked for again: נסו שוב calls 4.6 only.
    setStep3Mode('retry');
    if (stepRef.current !== 3) goTo(3, true);
    return error === 'E22' ? null : error;
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // REG 2.3: pick up where this device left off. Runs once, on the first render's values.
  const resume = useRef(() => {});
  resume.current = () => {
    const ready = (at: Step) => {
      setStatus('ready');
      if (at === 1) setStep(1);
      else goTo(at, true);
    };

    void (async () => {
      const user = await currentUser();
      if (!mounted.current) return;
      if (!user || user.is_anonymous) {
        setEmail(user?.new_email ?? '');
        ready(1);
        return;
      }
      setEmail(user.email ?? '');
      const stored = deviceStore.getConsent();
      if (stored) {
        setConsent(stored);
        const outcome = await flow.registerAccount(stored);
        if (!mounted.current) return;
        setStatus('ready');
        const error = afterRegister(outcome);
        if (error) report(error);
        return;
      }
      // REG 2.3: a registered account doesn't belong here (REG 3.1 access).
      const me = await fetchMe();
      if (!mounted.current) return;
      if (me.kind === 'registered') {
        markSignedIn(me.userId);
        navigate('/', { replace: true });
        return;
      }
      if (me.kind === 'failed' && me.error === 'E05') {
        sessionLost();
        return;
      }
      // Unregistered, or the check failed: ask for the consent; 4.6 settles the rest.
      setConsentOnly(true);
      ready(1);
    })();
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    resume.current();
  }, []);

  // Back and forward through the history entries the steps made.
  const onHistory = useRef<() => void>(() => {});
  onHistory.current = () => {
    const target = stepOf(location.state);
    const current = stepRef.current;
    if (status !== 'ready' || target === current) return;
    if (current === 2 && target === 1) setStep(1);
    else if (current === 1 && target === 2 && sentAt !== null) setStep(2);
    else if (current === 3) leave();
    else if (current === 4) finish(); // The account exists; an unsaved child stays as the draft.
  };
  useEffect(() => {
    if (location.key === lastKey.current) return;
    lastKey.current = location.key;
    onHistory.current();
  }, [location.key]);

  const actions = {
    report,

    /** Step 1: 4.1 when there is no session, then 4.2. */
    async sendCode(rawEmail: string, choice: RegConsent): Promise<ErrorId | null> {
      const address = normalizeEmail(rawEmail);
      if (address === email && sentAt !== null) {
        // The code to this address is already on its way.
        setConsent(choice);
        deviceStore.setConsent(choice);
        goTo(2, false);
        return null;
      }
      const result = await flow.sendCode(address, getToken);
      if (!result.ok) return result.error;
      setConsent(choice);
      deviceStore.setConsent(choice);
      setEmail(address);
      setEmailExists(result.emailExists);
      setSentAt(Date.now());
      lostResponse.current = false;
      goTo(2, false);
      return null;
    },

    /** Step 1 in consent-only mode: 4.6 with the choices, then branch as REG 2.3 says. */
    async confirmConsent(choice: RegConsent): Promise<ErrorId | null> {
      setConsent(choice);
      deviceStore.setConsent(choice);
      return afterRegister(await flow.registerAccount(choice));
    },

    /** Step 2: 4.3. */
    async verify(code: string): Promise<ErrorId | null> {
      const error = await flow.verifyCode(email, code, { afterLostResponse: lostResponse.current });
      lostResponse.current = error === 'E00' || error === 'E01';
      if (error) return error;
      goTo(3, true);
      return null;
    },

    /** Step 2: 4.4, or 4.2 again when the address got email_exists. */
    async resend(): Promise<ErrorId | null> {
      const result = await flow.resendCode(email, emailExists, getToken);
      if (result.ok) {
        setEmailExists(result.emailExists);
        setSentAt(Date.now());
        lostResponse.current = false;
        notifyInfo('register.step2.resent');
        return null;
      }
      // Asked too soon: the timer restarts at 60 seconds.
      if (result.error === 'E21') setSentAt(Date.now());
      return result.error;
    },

    /** Step 2: back to step 1 with the email filled in. */
    backToEmail() {
      navigate(-1);
    },

    /** Step 3: 4.5, then 4.6. */
    async submitPassword(password: string): Promise<ErrorId | null> {
      const error = await flow.setPassword(password);
      if (error) return error;
      passwordSetHere.current = true;
      const choice = consent ?? deviceStore.getConsent();
      if (!choice) {
        // Nothing to record yet: ask for the consent only.
        setConsentOnly(true);
        goTo(1, true);
        return null;
      }
      return afterRegister(await flow.registerAccount(choice));
    },

    /** Step 3 after E-22: 4.6 only. */
    async retryRegistration(): Promise<ErrorId | null> {
      const choice = consent ?? deviceStore.getConsent();
      if (!choice) {
        setConsentOnly(true);
        goTo(1, true);
        return null;
      }
      return afterRegister(await flow.registerAccount(choice));
    },

    /** Step 4: 4.7, then the main page. */
    /** Step 4's שמירת הילד/ה: one child is saved and the step stays open. */
    saveChild(child: NewChild): Promise<flow.SaveOutcome> {
      return flow.saveChildren([child], async () =>
        consent ? (await flow.registerAccount(consent)).ok : false,
      );
    },

    /** Step 4's סיום with forms still unsaved: they are saved, then registration ends. */
    async saveChildren(children: NewChild[]): Promise<flow.SaveOutcome> {
      const outcome = await flow.saveChildren(children, async () =>
        consent ? (await flow.registerAccount(consent)).ok : false,
      );
      if (outcome.ok) {
        deviceStore.clearChildrenDraft();
        finish();
      }
      return outcome;
    },

    /** Step 4: nothing about children is sent, and the draft is cleared. */
    skip() {
      deviceStore.clearChildrenDraft();
      finish();
    },

    /** Step 4 with nothing filled in: the same as finishing. */
    finish() {
      deviceStore.clearChildrenDraft();
      finish();
    },
  };

  return {
    status,
    step,
    consentOnly,
    email,
    consent,
    sentAt,
    step3Mode,
    versionDialog,
    actions,
  };
}
