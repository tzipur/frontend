import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { signOutOnDevice } from '../../../lib/account';
import { recoverySession } from '../../../lib/recoverySession';
import type { GetToken } from '../../Register/lib/authFlow';
import type { AnyErrorId, ErrorId } from '../../Register/lib/errors';
import { notifyError, notifyInfo, notifyWelcome } from '../../Register/lib/notify';
import { normalizeEmail } from '../../Register/lib/validation';
import {
  adoptRecoverySession,
  finishSignIn,
  sendRecoveryCode,
  setNewPassword,
  signOutOthers,
  verifyRecoveryCode,
} from '../../Login/lib/signInFlow';

export type ResetStep = 1 | 2 | 3;
export type ResetActions = ReturnType<typeof useResetPassword>['actions'];

/** Errors a step shows in place; every other error is a toast. */
const IN_PLACE = new Set<AnyErrorId>(['SIGN_E11', 'E20', 'E21', 'E30', 'E31', 'E32', 'E33', 'E34', 'SIGN_E32']);
/** Toasts that come with a נסו שוב button. */
const RETRYABLE = new Set<AnyErrorId>(['E01', 'E02']);

const stepOf = (state: unknown): ResetStep => {
  const value = (state as { resetStep?: unknown } | null)?.resetStep;
  return value === 2 || value === 3 ? value : 1;
};

const emailOf = (state: unknown) => {
  const email = (state as { email?: unknown } | null)?.email;
  return typeof email === 'string' ? email : '';
};

/** SIGN-LCK4 / E-33: the main page's toast when other devices couldn't be signed out. Retrying calls 4.5 only. */
function reportSignOutFailure() {
  notifyError('SIGN_E33', {
    retry: () =>
      void signOutOthers().then((ok) => {
        if (!ok) reportSignOutFailure();
      }),
  });
}

/**
 * Forgot password (SIGN 3.6): which step shows and the calls behind each
 * button. 04a→04b pushes a history entry, so back returns to 04a; 04c
 * replaces it, so back there returns to 04a as well. Only the code and a
 * saved password sign the parent in (SIGN-TBD7): until the password is
 * saved the code's session is held apart (lib/recoverySession), and leaving
 * 04c any other way ends it.
 */
export function useResetPassword(getToken: GetToken) {
  const navigate = useNavigate();
  const location = useLocation();

  const [step, setStepState] = useState<ResetStep>(1);
  const [email, setEmail] = useState(() => emailOf(location.state));
  const [sentAt, setSentAt] = useState<number | null>(null);

  const stepRef = useRef<ResetStep>(1);
  const lostResponse = useRef(false);
  /** 4.4 succeeded: saving again would only get "same password", so the button finishes the sign-in. */
  const passwordSaved = useRef(false);
  /** The 04c checkbox when the password was saved, for finishing by back. */
  const signOutChoice = useRef(true);
  const lastKey = useRef(location.key);

  const setStep = (next: ResetStep) => {
    stepRef.current = next;
    setStepState(next);
  };

  const goTo = (next: ResetStep, replace: boolean) => {
    setStep(next);
    navigate('.', { replace, state: { resetStep: next } });
  };

  const report = (error: AnyErrorId, retry?: () => void) => {
    if (error === 'E05') {
      // SIGN 4.4 case 5: the recovered session is gone; start again from 04a.
      // Before the hand-over only the held session is gone, and the device
      // keeps its own; after it, the device's session is the lost one.
      if (recoverySession.current()) recoverySession.abandon();
      else void signOutOnDevice({ lost: true });
      notifyError('E05');
      passwordSaved.current = false;
      setSentAt(null);
      goTo(1, true);
      return;
    }
    if (!IN_PLACE.has(error)) notifyError(error, { retry: RETRYABLE.has(error) ? retry : undefined });
  };

  /**
   * Once 4.4 is done: the code's session becomes the device's, 4.5 when
   * asked, then SIGN 2.3 steps 6–7: REG 2.3, the guest story, the main page.
   * Each step that succeeded is skipped on a retry.
   */
  const finish = async (signOutOtherDevices: boolean): Promise<AnyErrorId | null> => {
    if (recoverySession.current()) {
      const error = await adoptRecoverySession();
      if (error) return error;
      if (signOutOtherDevices && !(await signOutOthers())) reportSignOutFailure();
    }
    const outcome = await finishSignIn();
    if (outcome.kind === 'failed') return outcome.error;
    if (outcome.kind === 'unregistered') {
      navigate('/register', { replace: true });
      return null;
    }
    navigate('/', { replace: true });
    notifyWelcome(outcome.movedStoryId, 'signin.toast.reset');
    if (outcome.moveError) notifyError(outcome.moveError);
    return null;
  };

  // Back and forward through the history entries the steps made.
  const onHistory = useRef<() => void>(() => {});
  onHistory.current = () => {
    const target = stepOf(location.state);
    const current = stepRef.current;
    if (target === current) return;
    if (current === 2 && target === 1) setStep(1);
    else if (current === 1 && target === 2 && sentAt !== null) setStep(2);
    else if (current === 3 && passwordSaved.current) {
      // The code and the password are both done: signed in, as by the button.
      void finish(signOutChoice.current).then((error) => {
        if (error) navigate('/', { replace: true });
      });
    } else if (current === 3) {
      // The code alone signs nobody in (SIGN-TBD7): its session ends, and
      // 04a sends a new code, since this one is used.
      recoverySession.abandon();
      lostResponse.current = false;
      setSentAt(null);
      setStep(1);
    }
  };
  useEffect(() => {
    if (location.key === lastKey.current) return;
    lastKey.current = location.key;
    onHistory.current();
  }, [location.key]);

  // Leaving the page another way, like the logo, ends a session not yet handed over.
  useEffect(() => () => recoverySession.abandon(), []);

  const actions = {
    report,

    /** 04a: 4.2, then 04b whatever Supabase answers about the address (SEC-33). */
    async sendCode(rawEmail: string): Promise<AnyErrorId | null> {
      const address = normalizeEmail(rawEmail);
      if (address === email && sentAt !== null) {
        // The code to this address is already on its way.
        goTo(2, false);
        return null;
      }
      const result = await sendRecoveryCode(address, getToken);
      if (result !== null && result !== 'rate_limited') return result;
      setEmail(address);
      setSentAt(Date.now());
      lostResponse.current = false;
      goTo(2, false);
      return null;
    },

    /** 04b: 4.3; a correct code opens 04c, still signed in as before. */
    async verify(code: string): Promise<ErrorId | null> {
      const error = await verifyRecoveryCode(email, code, { afterLostResponse: lostResponse.current });
      lostResponse.current = error === 'E00' || error === 'E01';
      if (error) return error;
      goTo(3, true);
      return null;
    },

    /** 04b: 4.2 again, since Supabase has no resend for recovery. */
    async resend(): Promise<ErrorId | null> {
      const result = await sendRecoveryCode(email, getToken);
      if (result === null) {
        setSentAt(Date.now());
        lostResponse.current = false;
        notifyInfo('register.step2.resent');
        return null;
      }
      if (result === 'rate_limited') {
        // Asked too soon: the timer restarts at 60 seconds (E-21).
        setSentAt(Date.now());
        return 'E21';
      }
      // The address was accepted on 04a, so a refusal now is unexpected.
      return result === 'SIGN_E11' ? 'E02' : result;
    },

    /** 04b: back to 04a with the email filled in. */
    backToEmail() {
      navigate(-1);
    },

    /** 04c: 4.4, then signed in, 4.5 when asked, and the main page. */
    async savePassword(password: string, signOutOtherDevices: boolean): Promise<AnyErrorId | null> {
      if (!passwordSaved.current) {
        const error = await setNewPassword(password);
        if (error) return error;
        passwordSaved.current = true;
      }
      signOutChoice.current = signOutOtherDevices;
      return finish(signOutOtherDevices);
    },
  };

  return { step, email, sentAt, actions };
}
